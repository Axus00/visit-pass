/**
 * The page's one session: WorkOS AuthKit (`@workos-inc/authkit-js`) for the
 * identity and Organization, bound to the page's Confect `WebSocketClient` so
 * Convex runs every query and call with the current access token.
 *
 * It mirrors what `AuthKitProvider`, `ConvexProviderWithAuth` and
 * `useConvexAuthFromWorkOS` did in the React app:
 *
 * - AuthKit is `Loading` until its client initialises; `onRefresh` replaces
 *   the user and Organization unless nothing changed.
 * - Convex gets a new token fetcher whenever the user or Organization
 *   changes. Until Convex answers for it, `convexAuthenticated` is `null`, so
 *   the session is loading again during an Organization switch.
 * - The fetcher retries transient WorkOS refresh failures with backoff for up
 *   to two minutes, only while its session is still the current one, and
 *   answers `null` otherwise, which Convex reads as signed out.
 *
 * Closing the Layer disposes the AuthKit client and closes the connection.
 */
import { WebSocketClient } from '@confect/js';
import { RefreshError, type User, createClient } from '@workos-inc/authkit-js';
import * as Context from 'effect/Context';
import * as Data from 'effect/Data';
import * as Deferred from 'effect/Deferred';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Queue from 'effect/Queue';
import * as Schedule from 'effect/Schedule';
import * as Schema from 'effect/Schema';
import * as Stream from 'effect/Stream';
import * as SubscriptionRef from 'effect/SubscriptionRef';

import {
  type SessionState,
  type SessionUser,
  WorkOSState,
  initialSessionState,
} from '#domain/Session';

// AUTHKIT

/** The AuthKit client methods the session uses, as authkit-js's `Client` has them. */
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

/** What AuthKit's `onRefresh` reports. */
export interface AuthKitRefresh {
  readonly user: User;
  readonly organizationId?: string | undefined;
}

/**
 * Creates and initialises an AuthKit client that reports refreshes to
 * `onRefresh`. The live one is `createClient` from authkit-js; tests and the
 * screenshot fixture pass their own.
 */
export type CreateAuthKitClient = (
  onRefresh: (refresh: AuthKitRefresh) => void
) => Promise<AuthKitClient>;

/** The live AuthKit client for this page, as `AuthKitProvider` created it. */
export const liveAuthKit =
  (options: {
    readonly clientId: string;
    readonly redirectUri: string;
    /** Disposable preview hosts persist the session across reloads. */
    readonly devMode: boolean | undefined;
  }): CreateAuthKitClient =>
  (onRefresh) =>
    createClient(options.clientId, {
      redirectUri: options.redirectUri,
      ...(Predicate.isUndefined(options.devMode)
        ? {}
        : { devMode: options.devMode }),
      onRefresh,
    });

// ERRORS

/** AuthKit could not switch the session to the Organization. */
export class SwitchOrganizationFailed extends Schema.TaggedError<SwitchOrganizationFailed>()(
  'SwitchOrganizationFailed',
  { cause: Schema.Defect() }
) {}

// SERVICE

/**
 * The session as a service: its state now and on every change, and the
 * AuthKit actions. Signing in, up and out leave the page for WorkOS.
 */
export class Session extends Context.Service<
  Session,
  {
    /** The current state, then every change. */
    readonly changes: Stream.Stream<SessionState>;
    readonly get: Effect.Effect<SessionState>;
    /** Opens the AuthKit sign-in page; WorkOS echoes `returnTo` to `/callback`. */
    readonly signIn: (options: {
      readonly returnTo: string;
    }) => Effect.Effect<void>;
    /** Opens the AuthKit sign-up page; WorkOS echoes `returnTo` to `/callback`. */
    readonly signUp: (options: {
      readonly returnTo: string;
    }) => Effect.Effect<void>;
    /** Ends the WorkOS session and returns to `returnTo`, an absolute URL WorkOS allows. */
    readonly signOut: (options: {
      readonly returnTo: string;
    }) => Effect.Effect<void>;
    /** Switches the session's Organization; the new token reaches Convex before the session settles. */
    readonly switchToOrganization: (
      organizationId: string
    ) => Effect.Effect<void, SwitchOrganizationFailed>;
  }
>()('session/Session') {
  /**
   * The session over `authKit` and the `WebSocketClient` it requires. Provide
   * it with `layerLive`, or with a fake client and AuthKit in tests.
   */
  /** The session's state now, then every change, for a component's Subscription. */
  static readonly stateChanges: Stream.Stream<SessionState, never, Session> =
    Stream.unwrap(Session.useSync((session) => session.changes));

  static readonly layer = (
    authKit: CreateAuthKitClient
  ): Layer.Layer<Session, never, WebSocketClient.WebSocketClient> =>
    Layer.effect(Session, makeSession(authKit));

  /** The session and the page's Convex connection, both closed with the Layer. */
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
}

// IMPLEMENTATION

/** Transient WorkOS refresh failures: retried, not treated as sign-outs. */
const isTransientTokenError = (error: unknown) =>
  (error instanceof RefreshError && error.isTransient) ||
  error instanceof TypeError;

const transientTokenRetrySchedule = Schedule.min([
  Schedule.exponential('500 millis'),
  Schedule.spaced('30 seconds'),
]).pipe(Schedule.jittered, Schedule.upTo({ duration: '2 minutes' }));

type SessionEvent = Data.TaggedEnum<{
  Refreshed: { readonly refresh: AuthKitRefresh };
  Initialized: { readonly user: User | null };
  InitializationFailed: {};
  ConvexAnswered: {
    readonly generation: number;
    readonly isAuthenticated: boolean;
  };
}>;
const SessionEvent = Data.taggedEnum<SessionEvent>();

/** AuthKit's stored user can omit the nullable fields; they read as `null`. */
const toSessionUser = (user: User): SessionUser => ({
  id: user.id,
  email: user.email,
  firstName: user.firstName ?? null,
  lastName: user.lastName ?? null,
  profilePictureUrl: user.profilePictureUrl ?? null,
  lastSignInAt: user.lastSignInAt ?? null,
  updatedAt: user.updatedAt,
});

interface AuthKitSnapshot {
  readonly isLoading: boolean;
  readonly user: User | null;
  readonly organizationId: string | null;
}

/** `isEquivalentWorkOSSession` from authkit-react, for the fields the app reads. */
const isSameAuthKitSnapshot = (a: AuthKitSnapshot, b: AuthKitSnapshot) =>
  a.isLoading === b.isLoading &&
  a.user?.id === b.user?.id &&
  a.user?.updatedAt === b.user?.updatedAt &&
  a.organizationId === b.organizationId;

const workosStateOf = (snapshot: AuthKitSnapshot): WorkOSState => {
  if (snapshot.isLoading) return WorkOSState.Loading();
  if (Predicate.isNull(snapshot.user)) return WorkOSState.SignedOut();
  return WorkOSState.SignedIn({
    user: toSessionUser(snapshot.user),
    organizationId: snapshot.organizationId,
  });
};

/** Which Convex auth the snapshot needs: none yet, signed out, or a user and Organization. */
const bindingKeyOf = (snapshot: AuthKitSnapshot): string => {
  if (snapshot.isLoading) return 'loading';
  if (Predicate.isNull(snapshot.user)) return 'signed-out';
  return `${snapshot.user.id}:${snapshot.organizationId ?? ''}`;
};

const makeSession = Effect.fnUntraced(function* (
  createAuthKit: CreateAuthKitClient
) {
  const convex = yield* WebSocketClient.WebSocketClient;
  const state = yield* SubscriptionRef.make(initialSessionState);
  const events = yield* Queue.unbounded<SessionEvent>();
  const client = yield* Deferred.make<Option.Option<AuthKitClient>>();

  // The binding's state lives in one fiber, which handles every event in order.
  const machine = {
    snapshot: {
      isLoading: true,
      user: null,
      organizationId: null,
    } as AuthKitSnapshot,
    convexAuthenticated: null as boolean | null,
    bindingKey: 'loading',
    isBound: false,
    generation: 0,
  };

  const withClient = <A, E>(
    f: (client: AuthKitClient) => Effect.Effect<A, E>
  ): Effect.Effect<Option.Option<A>, E> =>
    Deferred.await(client).pipe(
      Effect.flatMap(
        Option.match({
          onNone: () => Effect.succeedNone,
          onSome: (live) => Effect.asSome(f(live)),
        })
      )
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
            // Stop retrying for a session that has been replaced.
            while: (error) =>
              machine.generation === generation &&
              isTransientTokenError(error.cause),
            schedule: transientTokenRetrySchedule,
          })
        )
      ).pipe(
        Effect.map(Option.getOrNull),
        // Convex expects `null` on token failure.
        Effect.orElseSucceed(() => null)
      );

  const rebind = Effect.gen(function* () {
    const key = bindingKeyOf(machine.snapshot);
    if (key === machine.bindingKey) return;

    const wasBound = machine.isBound;
    machine.bindingKey = key;
    machine.generation += 1;
    machine.isBound = false;
    machine.convexAuthenticated = key === 'signed-out' ? false : null;

    if (key === 'signed-out') {
      // Clears the old token: Convex reads a `null` token as signed out.
      if (wasBound) yield* convex.setAuth(() => Effect.succeed(null));
      return;
    }
    if (key === 'loading') return;

    const generation = machine.generation;
    machine.isBound = true;
    yield* convex.setAuth(fetchToken(generation), (isAuthenticated) =>
      Queue.offer(
        events,
        SessionEvent.ConvexAnswered({ generation, isAuthenticated })
      ).pipe(Effect.asVoid)
    );
  });

  const handle = (event: SessionEvent) =>
    Effect.gen(function* () {
      const next: AuthKitSnapshot = SessionEvent.$match(event, {
        Refreshed: ({ refresh }) => ({
          ...machine.snapshot,
          user: refresh.user,
          organizationId: refresh.organizationId ?? null,
        }),
        Initialized: ({ user }) => ({
          ...machine.snapshot,
          isLoading: false,
          user,
        }),
        InitializationFailed: () => ({
          ...machine.snapshot,
          isLoading: false,
          user: null,
        }),
        ConvexAnswered: () => machine.snapshot,
      });
      const isCurrentAnswer =
        event._tag === 'ConvexAnswered' &&
        event.generation === machine.generation;
      if (isCurrentAnswer) machine.convexAuthenticated = event.isAuthenticated;
      if (!isSameAuthKitSnapshot(machine.snapshot, next)) {
        machine.snapshot = next;
      }
      yield* rebind;
      yield* SubscriptionRef.set(state, {
        workos: workosStateOf(machine.snapshot),
        convexAuthenticated: machine.convexAuthenticated,
      });
    });

  yield* Stream.fromQueue(events).pipe(
    Stream.runForEach(handle),
    Effect.tapCause((cause) =>
      Effect.logError('The session stopped following AuthKit', cause)
    ),
    Effect.forkScoped
  );

  // The client initialises in the background, so the page renders `Loading`
  // at once. Acquiring is uninterruptible: a Layer closed mid-initialisation
  // waits for the client and then disposes it.
  yield* Effect.acquireRelease(
    Effect.tryPromise(() =>
      createAuthKit((refresh) => {
        Queue.offerUnsafe(events, SessionEvent.Refreshed({ refresh }));
      })
    ),
    (live) => Effect.sync(() => live.dispose())
  ).pipe(
    Effect.matchEffect({
      onFailure: (error) =>
        Effect.logError('AuthKit failed to initialise', error.cause).pipe(
          Effect.andThen(Deferred.succeed(client, Option.none())),
          Effect.andThen(
            Queue.offer(events, SessionEvent.InitializationFailed())
          )
        ),
      onSuccess: (live) =>
        Deferred.succeed(client, Option.some(live)).pipe(
          Effect.andThen(
            Queue.offer(
              events,
              SessionEvent.Initialized({ user: live.getUser() })
            )
          )
        ),
    }),
    Effect.forkScoped
  );

  // Deduplicated: an unchanged state is not published again.
  const changes = SubscriptionRef.changes(state).pipe(
    Stream.changesWith(
      (a, b) =>
        a.convexAuthenticated === b.convexAuthenticated &&
        a.workos._tag === b.workos._tag &&
        (a.workos._tag !== 'SignedIn' ||
          (b.workos._tag === 'SignedIn' &&
            a.workos.user.id === b.workos.user.id &&
            a.workos.user.updatedAt === b.workos.user.updatedAt &&
            a.workos.organizationId === b.workos.organizationId))
    )
  );

  return Session.of({
    changes,
    get: SubscriptionRef.get(state),
    signIn: ({ returnTo }) =>
      withClient((live) =>
        Effect.tryPromise(() => live.signIn({ state: { returnTo } }))
      ).pipe(
        Effect.catch((error) =>
          Effect.logError('AuthKit could not open its page', error.cause)
        ),
        Effect.asVoid
      ),
    signUp: ({ returnTo }) =>
      withClient((live) =>
        Effect.tryPromise(() => live.signUp({ state: { returnTo } }))
      ).pipe(
        Effect.catch((error) =>
          Effect.logError('AuthKit could not open its page', error.cause)
        ),
        Effect.asVoid
      ),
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
