import { SessionHost } from '#App';
import { AppRoute } from '#routes';
import { WebSocketClient } from '@confect/js';
import { assert, layer } from '@effect/vitest';
import * as Context from 'effect/Context';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Stream from 'effect/Stream';
import * as SubscriptionRef from 'effect/SubscriptionRef';
import { Component, Router } from 'effect/ui';
import { HtmlPlay } from 'effect/ui/html/testing';
import { Toaster } from 'effect/ui/kit';
import { Locator, TestHost } from 'effect/ui/testing';

import { type SessionState, WorkOSState } from '#domain/Session';
import { Session } from '#session/services/Session';

const signedIn: SessionState = {
  workos: WorkOSState.SignedIn({
    user: {
      id: 'user_ana',
      email: 'ana@example.org',
      firstName: 'Ana',
      lastName: null,
      profilePictureUrl: null,
      lastSignInAt: null,
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    organizationId: null,
  }),
  convexAuthenticated: true,
};

/** The `returnTo` of every sign-out the page started, and a way to re-render the root. */
class SignOuts extends Context.Service<
  SignOuts,
  {
    readonly all: () => ReadonlyArray<string>;
    /** Publishes the same session again, which re-renders the root around the page. */
    readonly republish: Effect.Effect<void>;
  }
>()('test/SignOuts') {}

const sessionLayer = Layer.effectContext(
  Effect.gen(function* () {
    const ref = yield* SubscriptionRef.make(signedIn);
    const signOuts: Array<string> = [];
    const client = {
      url: 'https://test.convex.cloud',
      setAuth: () => Effect.void,
      reactiveQueryResult: () => Stream.never,
    } as unknown as WebSocketClient.WebSocketClient;
    return Context.make(WebSocketClient.WebSocketClient, client).pipe(
      Context.add(
        Session,
        Session.of({
          changes: SubscriptionRef.changes(ref),
          get: SubscriptionRef.get(ref),
          signIn: () => Effect.void,
          signUp: () => Effect.void,
          signOut: ({ returnTo }) =>
            Effect.sync(() => {
              signOuts.push(returnTo);
            }),
          switchToOrganization: () => Effect.void,
        })
      ),
      Context.add(SignOuts, {
        all: () => [...signOuts],
        republish: SubscriptionRef.set(ref, { ...signedIn }),
      })
    );
  })
);

const AppUnderTest = SessionHost.pipe(
  Component.provide([Toaster.layer, Router.Replace.layer])
);

const testLayer = sessionLayer.pipe(
  Layer.provideMerge(Router.memory({ routes: AppRoute, url: '/signout' })),
  Layer.provideMerge(TestHost.layer())
);

/** Waits until the page has started `count` sign-outs. */
const signOutsAfter = (count: number) =>
  Effect.gen(function* () {
    const signOuts = yield* SignOuts;
    for (let turn = 0; turn < 100 && signOuts.all().length < count; turn++)
      yield* Effect.yieldNow;
    return signOuts.all();
  });

layer(testLayer, { buildPerTest: true })('/signout', (it) => {
  it.effect(
    'starts one sign-out that returns to the absolute same-origin callback',
    () =>
      Effect.gen(function* () {
        const play = yield* HtmlPlay.make(AppUnderTest, Router.props(AppRoute));
        yield* play.expect(Locator.text('Cerrando sesión')).toExist();

        const [returnTo, ...others] = yield* signOutsAfter(1);
        assert.deepStrictEqual(others, []);
        const url = new URL(returnTo ?? '');
        assert.strictEqual(url.origin, window.location.origin);
        assert.strictEqual(url.pathname, '/signout-callback');
        assert.strictEqual(url.search, '');
      })
  );

  it.effect('holds through re-renders of the page', () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(AppUnderTest, Router.props(AppRoute));
      yield* play.expect(Locator.text('Cerrando sesión')).toExist();
      yield* signOutsAfter(1);

      const signOuts = yield* SignOuts;
      yield* signOuts.republish;
      yield* signOuts.republish;
      for (let turn = 0; turn < 20; turn++) yield* Effect.yieldNow;

      yield* play.expect(Locator.text('Cerrando sesión')).toExist();
      assert.strictEqual(signOuts.all().length, 1);
    })
  );

  it.effect('starts one new sign-out on a new visit', () =>
    Effect.gen(function* () {
      const router = yield* Router.Router;
      const play = yield* HtmlPlay.make(AppUnderTest, Router.props(AppRoute));
      yield* play.expect(Locator.text('Cerrando sesión')).toExist();
      yield* signOutsAfter(1);

      yield* router.navigate('/app/perfil');
      yield* play.expect(Locator.text('Cerrando sesión')).toBeAbsent();
      yield* router.navigate('/signout');
      yield* play.expect(Locator.text('Cerrando sesión')).toExist();

      assert.strictEqual((yield* signOutsAfter(2)).length, 2);
    })
  );
});
