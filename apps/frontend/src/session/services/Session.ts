/** WorkOS AuthKit session bound to the page's Confect `WebSocketClient`. */
import { WebSocketClient } from '@confect/js';
import { RefreshError, type User, createClient } from '@workos-inc/authkit-js';
import {
  Context,
  Deferred,
  Effect,
  Layer,
  Predicate,
  Queue,
  Schedule,
  Schema,
  Stream,
  SubscriptionRef,
} from 'effect';
import { Subscription } from 'effect/ui';

import {
  type SessionState,
  WorkOSState,
  initialSessionState,
} from '#domain/Session';

export interface AuthKitClient {
  readonly signIn: (options: { readonly state: unknown }) => Promise<void>;
  readonly signUp: (options: { readonly state: unknown }) => Promise<void>;
  readonly signOut: (options: { readonly returnTo: string }) => void;
  readonly switchToOrganization: (options: {
    readonly organizationId: string;
  }) => Promise<void>;
  readonly getAccessToken: (options?: {
    readonly forceRefresh?: boolean;
  }) => Promise<string>;
  readonly getUser: () => User | null;
  readonly dispose: () => void;
}

export interface AuthKitRefresh {
  readonly user: User;
  readonly organizationId?: string | undefined;
}

export type CreateAuthKitClient = (
  onRefresh: (refresh: AuthKitRefresh) => void
) => Promise<AuthKitClient>;

/**
 * Creates the live AuthKit client for this page. A build sends AuthKit's
 * WorkOS calls to the page's own host, which forwards them to the backend and
 * keeps the refresh token in an HttpOnly cookie (ADR 0012). The dev server
 * keeps it in localStorage.
 */
export const liveAuthKit =
  (options: {
    readonly clientId: string;
    readonly location: Pick<
      Location,
      'origin' | 'hostname' | 'port' | 'protocol'
    >;
    readonly isDevServer: boolean;
  }): CreateAuthKitClient =>
  (onRefresh) =>
    createClient(options.clientId, {
      redirectUri: `${options.location.origin}/callback`,
      ...(options.isDevServer
        ? { devMode: true }
        : {
            devMode: false,
            apiHostname: options.location.hostname,
            https: options.location.protocol === 'https:',
            ...(options.location.port === ''
              ? {}
              : { port: Number(options.location.port) }),
          }),
      onRefresh,
    });

/** AuthKit could not switch the session to the requested Organization. */
export class SwitchOrganizationFailed extends Schema.TaggedError<SwitchOrganizationFailed>()(
  'SwitchOrganizationFailed',
  { cause: Schema.Defect() }
) {}

type ReturnToArg = { readonly returnTo: string };

/** Reactive session state and WorkOS AuthKit actions. */
export class Session extends Context.Service<
  Session,
  {
    readonly changes: Stream.Stream<SessionState>;
    readonly get: Effect.Effect<SessionState>;
    readonly signIn: (options: ReturnToArg) => Effect.Effect<void>;
    readonly signUp: (options: ReturnToArg) => Effect.Effect<void>;
    readonly signOut: (options: ReturnToArg) => Effect.Effect<void>;
    readonly switchToOrganization: (
      organizationId: string
    ) => Effect.Effect<void, SwitchOrganizationFailed>;
  }
>()('session/Session') {
  static readonly stateChanges: Stream.Stream<SessionState, never, Session> =
    Stream.unwrap(Session.useSync((session) => session.changes));

  /** Subscribes a component to `Session.stateChanges` under the `'session'` key. */
  static readonly subscription = <Msg>(
    toMessage: (session: SessionState) => Msg
  ): Subscription.Subscription<Msg, Session> =>
    Subscription.make('session', Stream.map(Session.stateChanges, toMessage));

  static readonly layer = (
    authKit: CreateAuthKitClient
  ): Layer.Layer<Session, never, WebSocketClient.WebSocketClient> =>
    Layer.effect(Session, makeSession(authKit));

  /** Provides both `Session` and the page's `WebSocketClient`. */
  static readonly layerLive = (options: {
    readonly convexUrl: string;
    readonly authKit: CreateAuthKitClient;
  }): Layer.Layer<Session | WebSocketClient.WebSocketClient> =>
    Session.layer(options.authKit).pipe(
      Layer.provideMerge(
        WebSocketClient.layer(options.convexUrl, {
          initialAuthTokenReuse: true,
        })
      )
    );

  /**
   * The session of the build-time render of `/`: nobody is signed in at
   * build time, so it stays `Loading`, and its Convex client is disabled, so
   * the render opens no connection. The page draws its signed-out actions
   * until the browser's AuthKit answers.
   */
  static readonly layerUnresolved = (
    convexUrl: string
  ): Layer.Layer<Session | WebSocketClient.WebSocketClient> =>
    Layer.succeed(
      Session,
      Session.of({
        changes: Stream.make(initialSessionState),
        get: Effect.succeed(initialSessionState),
        signIn: () => Effect.void,
        signUp: () => Effect.void,
        signOut: () => Effect.void,
        switchToOrganization: () => Effect.void,
      })
    ).pipe(Layer.merge(WebSocketClient.layer(convexUrl, { disabled: true })));
}

const isTransientTokenError = (error: unknown) =>
  (error instanceof RefreshError && error.isTransient) ||
  error instanceof TypeError;

const transientTokenRetrySchedule = Schedule.min([
  Schedule.exponential('500 millis'),
  Schedule.spaced('30 seconds'),
]).pipe(Schedule.jittered, Schedule.upTo({ duration: '2 minutes' }));

const makeSession = Effect.fnUntraced(function* (
  createAuthKit: CreateAuthKitClient
) {
  const convex = yield* WebSocketClient.WebSocketClient;
  const state = yield* SubscriptionRef.make(initialSessionState);
  const events = yield* Queue.unbounded<Effect.Effect<void>>();
  const client = yield* Deferred.make<AuthKitClient | null>();

  // Only the queue consumer advances the binding. A late Convex answer must
  // never authenticate a newer account or organization.
  const binding = { generation: 0, organizationId: null as string | null };

  const withClient = <A, E>(f: (live: AuthKitClient) => Effect.Effect<A, E>) =>
    Effect.flatMap(Deferred.await(client), (live) =>
      Predicate.isNull(live) ? Effect.succeed(null) : f(live)
    );

  const fetchToken =
    (generation: number) =>
    ({ forceRefreshToken }: { readonly forceRefreshToken: boolean }) =>
      withClient((live) =>
        Effect.tryPromise(() =>
          forceRefreshToken
            ? live.getAccessToken({ forceRefresh: true })
            : live.getAccessToken()
        ).pipe(
          Effect.retry({
            while: (error) =>
              binding.generation === generation &&
              isTransientTokenError(error.cause),
            schedule: transientTokenRetrySchedule,
          })
        )
      ).pipe(Effect.orElseSucceed(() => null));

  const onConvexAnswered = Effect.fnUntraced(function* (
    generation: number,
    convexAuthenticated: boolean
  ) {
    if (generation !== binding.generation) return;
    const current = yield* SubscriptionRef.get(state);
    if (current.convexAuthenticated === convexAuthenticated) return;
    yield* SubscriptionRef.set(state, { ...current, convexAuthenticated });
  });

  const applyUser = Effect.fnUntraced(function* (
    user: User | null,
    refreshedOrg?: string | null
  ) {
    const current = yield* SubscriptionRef.get(state);
    const previous = current.workos;
    // AuthKit can refresh before createClient returns the authoritative user.
    if (Predicate.isNotUndefined(refreshedOrg)) {
      binding.organizationId = refreshedOrg;
      if (previous._tag === 'Loading') return;
    }
    if (Predicate.isNull(user)) {
      binding.generation++;
      if (previous._tag === 'SignedIn')
        yield* convex.setAuth(() => Effect.succeed(null));
      return yield* SubscriptionRef.set(state, {
        workos: WorkOSState.SignedOut(),
        convexAuthenticated: false,
      });
    }

    const organizationId = binding.organizationId;
    const sameBinding =
      previous._tag === 'SignedIn' &&
      previous.user.id === user.id &&
      previous.organizationId === organizationId;
    const unchanged = sameBinding && previous.user.updatedAt === user.updatedAt;
    if (unchanged) return;
    const workos = WorkOSState.SignedIn({
      organizationId,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName ?? null,
        lastName: user.lastName ?? null,
        profilePictureUrl: user.profilePictureUrl ?? null,
        lastSignInAt: user.lastSignInAt ?? null,
        updatedAt: user.updatedAt,
      },
    });
    if (sameBinding)
      return yield* SubscriptionRef.set(state, { ...current, workos });

    const generation = ++binding.generation;
    yield* convex.setAuth(fetchToken(generation), (authenticated) =>
      Queue.offer(events, onConvexAnswered(generation, authenticated)).pipe(
        Effect.asVoid
      )
    );
    yield* SubscriptionRef.set(state, { workos, convexAuthenticated: null });
  });

  yield* Stream.fromQueue(events).pipe(
    Stream.runForEach((step) => step),
    Effect.tapCause((cause) =>
      Effect.logError('The session stopped following AuthKit', cause)
    ),
    Effect.forkScoped
  );

  // Acquires in the background so the page renders `Loading` immediately;
  // uninterruptible acquisition ensures a closed Layer waits and disposes it.
  yield* Effect.acquireRelease(
    Effect.tryPromise(() =>
      createAuthKit((refresh) => {
        Queue.offerUnsafe(
          events,
          applyUser(refresh.user, refresh.organizationId ?? null)
        );
      })
    ),
    (live) => Effect.sync(() => live.dispose())
  ).pipe(
    Effect.matchEffect({
      onFailure: (error) =>
        Effect.logError('AuthKit failed to initialise', error.cause).pipe(
          Effect.andThen(Deferred.succeed(client, null)),
          Effect.andThen(Queue.offer(events, applyUser(null)))
        ),
      onSuccess: (live) =>
        Deferred.succeed(client, live).pipe(
          Effect.andThen(Queue.offer(events, applyUser(live.getUser())))
        ),
    }),
    Effect.forkScoped
  );

  const openHosted = (method: 'signIn' | 'signUp') =>
    Effect.fnUntraced(function* ({ returnTo }: ReturnToArg) {
      const live = yield* Deferred.await(client);
      if (Predicate.isNull(live)) return;
      yield* Effect.tryPromise(() =>
        live[method]({ state: { returnTo } })
      ).pipe(
        Effect.catch((error) =>
          Effect.logError('AuthKit could not open its page', error.cause)
        )
      );
    });

  return Session.of({
    changes: SubscriptionRef.changes(state),
    get: SubscriptionRef.get(state),
    signIn: openHosted('signIn'),
    signUp: openHosted('signUp'),
    signOut: ({ returnTo }) =>
      withClient((live) => Effect.sync(() => live.signOut({ returnTo }))).pipe(
        Effect.asVoid
      ),
    switchToOrganization: (organizationId) =>
      withClient((live) =>
        Effect.tryPromise({
          try: () => live.switchToOrganization({ organizationId }),
          catch: (cause) => new SwitchOrganizationFailed({ cause }),
        })
      ).pipe(Effect.asVoid),
  });
});
