import { Ref } from '@confect/core';
import { WebSocketClient } from '@confect/js';
import { assert, layer } from '@effect/vitest';
import * as Context from 'effect/Context';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Result from 'effect/Result';
import * as Stream from 'effect/Stream';
import * as SubscriptionRef from 'effect/SubscriptionRef';
import { Component, Router } from 'effect/ui';
import { HtmlPlay } from 'effect/ui/html/testing';
import { Toaster } from 'effect/ui/kit';
import { Locator, TestHost } from 'effect/ui/testing';

import { SessionHost } from './App.ts';
import {
  type SessionState,
  WorkOSState,
  initialSessionState,
} from './domain/Session.ts';
import { AppRoute } from './routes.ts';
import { Session } from './session/services/Session.ts';

/** Controls the fake session and counts the Convex subscriptions the app holds. */
class Harness extends Context.Service<
  Harness,
  {
    readonly setSession: (state: SessionState) => Effect.Effect<void>;
    readonly opened: () => ReadonlyArray<string>;
    readonly open: () => ReadonlyArray<string>;
  }
>()('test/Harness') {}

const signedIn = (userId: string, organizationId: string | null) => ({
  workos: WorkOSState.SignedIn({
    user: {
      id: userId,
      email: `${userId}@example.org`,
      firstName: null,
      lastName: null,
      profilePictureUrl: null,
      lastSignInAt: null,
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    organizationId,
  }),
  convexAuthenticated: true,
});

const harnessLayer = Layer.effectContext(
  Effect.gen(function* () {
    const state =
      yield* SubscriptionRef.make<SessionState>(initialSessionState);
    const opened: Array<string> = [];
    const open = new Set<string>();
    let next = 0;

    const reactiveQueryResult = (ref: Ref.Any) => {
      const name = Ref.getConvexFunctionName(ref);
      const value = name === 'memberships:myAccess' ? null : [];
      return Stream.unwrap(
        Effect.acquireRelease(
          Effect.sync(() => {
            next += 1;
            const id = `${name}#${next}`;
            opened.push(id);
            open.add(id);
            return id;
          }),
          (id) => Effect.sync(() => open.delete(id))
        ).pipe(
          Effect.as(
            Stream.concat(Stream.succeed(Result.succeed(value)), Stream.never)
          )
        )
      ).pipe(Stream.scoped);
    };

    const client = {
      url: 'https://test.convex.cloud',
      setAuth: () => Effect.void,
      reactiveQueryResult,
    } as unknown as WebSocketClient.WebSocketClient;

    const session = Session.of({
      changes: SubscriptionRef.changes(state),
      get: SubscriptionRef.get(state),
      signIn: () => Effect.void,
      signUp: () => Effect.void,
      signOut: () => Effect.void,
      switchToOrganization: () => Effect.void,
    });

    return Context.make(WebSocketClient.WebSocketClient, client).pipe(
      Context.add(Session, session),
      Context.add(Harness, {
        setSession: (next) => SubscriptionRef.set(state, next),
        opened: () => [...opened],
        open: () => [...open].sort(),
      })
    );
  })
);

const AppUnderTest = SessionHost.pipe(
  Component.provide([Toaster.layer, Router.Replace.layer])
);

const atUrl = (url: string) =>
  harnessLayer.pipe(
    Layer.provideMerge(Router.memory({ routes: AppRoute, url })),
    Layer.provideMerge(TestHost.layer())
  );

const probe = (name: string) => Locator.attr('data-probe', name);

layer(atUrl('/sandbox/foundation'), { buildPerTest: true })(
  'App session scope',
  (it) => {
    it.effect(
      'gives each user and Organization its own subscriptions and closes the old ones',
      () =>
        Effect.gen(function* () {
          const harness = yield* Harness;
          const play = yield* HtmlPlay.make(
            AppUnderTest,
            Router.props(AppRoute)
          );

          // Loading: the gate shows the spinner and opens nothing.
          yield* play.expect(Locator.text('Preparando tu espacio')).toExist();
          assert.deepStrictEqual(harness.open(), []);

          yield* harness.setSession(signedIn('user_ana', 'org_a'));
          yield* play.expect(probe('access')).toHaveText('syncing');
          yield* play.expect(probe('apartments')).toHaveText('apartments:0');
          assert.deepStrictEqual(harness.open(), [
            'apartments:list#2',
            'memberships:myAccess#1',
          ]);

          // An Organization switch replaces both subscriptions.
          yield* harness.setSession(signedIn('user_ana', 'org_b'));
          yield* play
            .expect(probe('session-key'))
            .toHaveText('session-key:user_ana:org_b');
          assert.isFalse(harness.open().some((id) => id.endsWith('#1')));
          assert.isFalse(harness.open().some((id) => id.endsWith('#2')));
          assert.strictEqual(harness.open().length, 2);

          // Another user starts from an empty cache too.
          yield* harness.setSession(signedIn('user_bob', null));
          yield* play
            .expect(probe('session-key'))
            .toHaveText('session-key:user_bob:');
          yield* play
            .expect(probe('apartments'))
            .toHaveText('apartments:disabled');
          assert.deepStrictEqual(
            harness.open().map((id) => id.split('#')[0]),
            ['memberships:myAccess']
          );

          // Signing out closes every subscription and leaves for /signin.
          yield* harness.setSession({
            workos: WorkOSState.SignedOut(),
            convexAuthenticated: false,
          });
          yield* play
            .expect(Locator.text('Te estamos llevando al inicio de sesión'))
            .toExist();
          assert.deepStrictEqual(harness.open(), []);
          const router = yield* Router.Router;
          assert.strictEqual(
            router.location().url,
            '/signin?returnTo=%2Fsandbox%2Ffoundation'
          );
        })
    );
  }
);

layer(atUrl('/app'), { buildPerTest: true })('App gate', (it) => {
  it.effect(
    'sends an anonymous visitor to /signin with the page to return to',
    () =>
      Effect.gen(function* () {
        const harness = yield* Harness;
        const play = yield* HtmlPlay.make(AppUnderTest, Router.props(AppRoute));
        yield* play.expect(Locator.text('Preparando tu espacio')).toExist();
        yield* harness.setSession({
          workos: WorkOSState.SignedOut(),
          convexAuthenticated: false,
        });
        yield* play
          .expect(Locator.text('Te estamos llevando al inicio de sesión'))
          .toExist();
        const router = yield* Router.Router;
        assert.strictEqual(router.location().url, '/signin?returnTo=%2Fapp');
      })
  );
});
