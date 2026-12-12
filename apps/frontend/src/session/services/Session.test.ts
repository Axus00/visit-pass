import { WebSocketClient } from '@confect/js';
import { assert, describe, it } from '@effect/vitest';
import { RefreshError, type User } from '@workos-inc/authkit-js';
import * as Effect from 'effect/Effect';
import * as Fiber from 'effect/Fiber';
import * as Layer from 'effect/Layer';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Stream from 'effect/Stream';
import { TestClock } from 'effect/testing';

import {
  type SessionState,
  isSessionAnonymous,
  isSessionAuthenticated,
  isSessionLoading,
  sessionKey,
} from '#domain/Session';

import { type AuthKitClient, type AuthKitRefresh, Session } from './Session.ts';

const ana: User = {
  object: 'user',
  id: 'user_ana',
  email: 'ana@example.org',
  emailVerified: true,
  profilePictureUrl: null,
  firstName: 'Ana',
  lastName: 'Gómez',
  lastSignInAt: '2026-01-15T17:00:00.000Z',
  externalId: undefined,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

type FetchToken = (args: {
  readonly forceRefreshToken: boolean;
}) => Effect.Effect<string | null | undefined>;
type OnChange = (isAuthenticated: boolean) => Effect.Effect<void>;

/**
 * A fake AuthKit and Convex client. `bindings` records every `setAuth`, so a
 * test can answer for Convex and call the token fetcher it was given.
 */
const makeHarness = (options: {
  readonly user: User | null;
  readonly organizationId?: string;
}) => {
  const bindings: Array<{ fetchToken: FetchToken; onChange?: OnChange }> = [];
  const tokenCalls: Array<{ readonly forceRefresh: boolean }> = [];
  let tokenResult: () => Promise<string> = () => Promise.resolve('token');
  let refresh: (refresh: AuthKitRefresh) => void = () => undefined;
  let disposed = 0;

  const client: AuthKitClient = {
    signIn: () => Promise.resolve(),
    signUp: () => Promise.resolve(),
    signOut: () => undefined,
    switchToOrganization: ({ organizationId }) => {
      if (Predicate.isNotNull(options.user))
        refresh({ user: options.user, organizationId });
      return Promise.resolve();
    },
    getAccessToken: (args) => {
      tokenCalls.push({ forceRefresh: args?.forceRefresh === true });
      return tokenResult();
    },
    getUser: () => options.user,
    dispose: () => {
      disposed += 1;
    },
  };

  const convex = {
    url: 'https://test.convex.cloud',
    setAuth: (fetchToken: FetchToken, onChange?: OnChange) =>
      Effect.sync(() => {
        bindings.push(
          Predicate.isUndefined(onChange)
            ? { fetchToken }
            : { fetchToken, onChange }
        );
      }),
  } as unknown as WebSocketClient.WebSocketClient;

  const layer = Session.layer((onRefresh) => {
    refresh = onRefresh;
    const hasOrganization =
      Predicate.isNotNull(options.user) &&
      Predicate.isNotUndefined(options.organizationId);
    if (hasOrganization)
      onRefresh({ user: options.user, organizationId: options.organizationId });
    return Promise.resolve(client);
  }).pipe(
    Layer.provide(Layer.succeed(WebSocketClient.WebSocketClient, convex))
  );

  return {
    layer,
    bindings,
    tokenCalls,
    setTokenResult: (result: () => Promise<string>) => {
      tokenResult = result;
    },
    refresh: (next: AuthKitRefresh) => refresh(next),
    disposed: () => disposed,
  };
};

/** The first state, from now on, that satisfies `predicate`. */
const awaitState = (predicate: (state: SessionState) => boolean) =>
  Session.use((session) =>
    session.changes.pipe(Stream.filter(predicate), Stream.runHead)
  ).pipe(Effect.map(Option.getOrThrow));

const answer = (
  binding: { readonly onChange?: OnChange } | undefined,
  isAuthenticated: boolean
) => binding?.onChange?.(isAuthenticated) ?? Effect.die('no binding');

describe('Session', () => {
  it.effect(
    'is loading until AuthKit initialises, then signed out without a user',
    () =>
      Effect.gen(function* () {
        const harness = makeHarness({ user: null });
        yield* Effect.gen(function* () {
          const first = yield* Session.use((session) => session.get);
          assert.isTrue(isSessionLoading(first));

          const settled = yield* awaitState(
            (state) => !isSessionLoading(state)
          );
          assert.isTrue(isSessionAnonymous(settled));
          assert.strictEqual(settled.workos._tag, 'SignedOut');
          // Convex never had a token, so nothing is cleared either.
          assert.strictEqual(harness.bindings.length, 0);
        }).pipe(Effect.provide(harness.layer));
      })
  );

  it.effect(
    'signs in once Convex accepts the token for the user and Organization',
    () =>
      Effect.gen(function* () {
        const harness = makeHarness({ user: ana, organizationId: 'org_a' });
        yield* Effect.gen(function* () {
          const bound = yield* awaitState(
            (state) => state.workos._tag === 'SignedIn'
          );
          // AuthKit is ready, but Convex has not answered: still loading.
          assert.isTrue(isSessionLoading(bound));
          assert.strictEqual(harness.bindings.length, 1);

          yield* answer(harness.bindings[0], true);
          const signedIn = yield* awaitState(isSessionAuthenticated);
          assert.strictEqual(sessionKey(signedIn), 'user_ana:org_a');
        }).pipe(Effect.provide(harness.layer));
      })
  );

  it.effect(
    're-authenticates on an Organization switch and ignores the old binding',
    () =>
      Effect.gen(function* () {
        const harness = makeHarness({ user: ana, organizationId: 'org_a' });
        yield* Effect.gen(function* () {
          yield* awaitState((state) => state.workos._tag === 'SignedIn');
          yield* answer(harness.bindings[0], true);
          yield* awaitState(isSessionAuthenticated);

          yield* Session.use((session) =>
            session.switchToOrganization('org_b')
          );
          const switching = yield* awaitState(
            (state) => sessionKey(state) === 'user_ana:org_b'
          );
          assert.isTrue(isSessionLoading(switching));
          assert.strictEqual(harness.bindings.length, 2);

          // A late answer for the replaced session changes nothing.
          yield* answer(harness.bindings[0], true);
          yield* Effect.yieldNow;
          assert.isTrue(
            isSessionLoading(yield* Session.use((session) => session.get))
          );

          yield* answer(harness.bindings[1], true);
          const switched = yield* awaitState(isSessionAuthenticated);
          assert.strictEqual(sessionKey(switched), 'user_ana:org_b');
        }).pipe(Effect.provide(harness.layer));
      })
  );

  it.effect(
    'keeps the binding when a refresh changes nothing the app reads',
    () =>
      Effect.gen(function* () {
        const harness = makeHarness({ user: ana, organizationId: 'org_a' });
        yield* Effect.gen(function* () {
          yield* awaitState((state) => state.workos._tag === 'SignedIn');
          harness.refresh({ user: ana, organizationId: 'org_a' });
          yield* answer(harness.bindings[0], true);
          yield* awaitState(isSessionAuthenticated);
          assert.strictEqual(harness.bindings.length, 1);
        }).pipe(Effect.provide(harness.layer));
      })
  );

  it.effect(
    'updates profile details without resetting the authenticated binding',
    () =>
      Effect.gen(function* () {
        const harness = makeHarness({ user: ana, organizationId: 'org_a' });
        yield* Effect.gen(function* () {
          yield* awaitState((state) => state.workos._tag === 'SignedIn');
          yield* answer(harness.bindings[0], true);
          yield* awaitState(isSessionAuthenticated);

          harness.refresh({
            user: {
              ...ana,
              firstName: 'Anita',
              updatedAt: '2026-02-01T00:00:00.000Z',
            },
            organizationId: 'org_a',
          });
          const refreshed = yield* awaitState(
            ({ workos }) =>
              workos._tag === 'SignedIn' && workos.user.firstName === 'Anita'
          );
          assert.isTrue(isSessionAuthenticated(refreshed));
          assert.strictEqual(harness.bindings.length, 1);
        }).pipe(Effect.provide(harness.layer));
      })
  );

  it.effect('another user gets a new binding and a new session key', () =>
    Effect.gen(function* () {
      const harness = makeHarness({ user: ana, organizationId: 'org_a' });
      yield* Effect.gen(function* () {
        yield* awaitState((state) => state.workos._tag === 'SignedIn');
        yield* answer(harness.bindings[0], true);
        yield* awaitState(isSessionAuthenticated);

        harness.refresh({
          user: { ...ana, id: 'user_bob', email: 'bob@example.org' },
          organizationId: 'org_a',
        });
        const replaced = yield* awaitState(
          (state) => sessionKey(state) === 'user_bob:org_a'
        );
        assert.isTrue(isSessionLoading(replaced));
        assert.strictEqual(harness.bindings.length, 2);
      }).pipe(Effect.provide(harness.layer));
    })
  );

  it.effect('the token fetcher forces a refresh only when Convex asks', () =>
    Effect.gen(function* () {
      const harness = makeHarness({ user: ana, organizationId: 'org_a' });
      yield* Effect.gen(function* () {
        yield* awaitState((state) => state.workos._tag === 'SignedIn');
        const binding = harness.bindings[0];
        assert.isDefined(binding);
        yield* binding.fetchToken({ forceRefreshToken: false });
        yield* binding.fetchToken({ forceRefreshToken: true });
        assert.deepStrictEqual(harness.tokenCalls, [
          { forceRefresh: false },
          { forceRefresh: true },
        ]);
      }).pipe(Effect.provide(harness.layer));
    })
  );

  it.effect(
    'retries transient refresh failures for at most two minutes, then answers null',
    () =>
      Effect.gen(function* () {
        const harness = makeHarness({ user: ana, organizationId: 'org_a' });
        yield* Effect.gen(function* () {
          yield* awaitState((state) => state.workos._tag === 'SignedIn');
          harness.setTokenResult(() =>
            Promise.reject(new TypeError('offline'))
          );
          const binding = harness.bindings[0];
          assert.isDefined(binding);

          const fiber = yield* Effect.forkChild(
            binding.fetchToken({ forceRefreshToken: false })
          );
          for (let second = 0; second < 180; second += 1) {
            yield* TestClock.adjust('1 second');
            yield* Effect.promise(() => Promise.resolve());
          }
          const token = yield* Fiber.join(fiber);
          assert.isNull(token);
          assert.isAbove(harness.tokenCalls.length, 2);
        }).pipe(Effect.provide(harness.layer));
      })
  );

  it.effect('stops retrying once its session has been replaced', () =>
    Effect.gen(function* () {
      const harness = makeHarness({ user: ana, organizationId: 'org_a' });
      yield* Effect.gen(function* () {
        yield* awaitState((state) => state.workos._tag === 'SignedIn');
        harness.setTokenResult(() =>
          Promise.reject(new RefreshError('network', { isTransient: true }))
        );
        const binding = harness.bindings[0];
        assert.isDefined(binding);

        const fiber = yield* Effect.forkChild(
          binding.fetchToken({ forceRefreshToken: false })
        );
        yield* Effect.promise(() => Promise.resolve());
        harness.refresh({ user: ana, organizationId: 'org_b' });
        yield* awaitState((state) => sessionKey(state) === 'user_ana:org_b');
        const callsAtSwitch = harness.tokenCalls.length;

        yield* TestClock.adjust('1 second');
        const token = yield* Fiber.join(fiber);
        assert.isNull(token);
        assert.strictEqual(harness.tokenCalls.length, callsAtSwitch);
      }).pipe(Effect.provide(harness.layer));
    })
  );

  it.effect('disposes the AuthKit client when the layer closes', () =>
    Effect.gen(function* () {
      const harness = makeHarness({ user: ana, organizationId: 'org_a' });
      yield* awaitState((state) => state.workos._tag === 'SignedIn').pipe(
        Effect.provide(harness.layer)
      );
      assert.strictEqual(harness.disposed(), 1);
    })
  );
});
