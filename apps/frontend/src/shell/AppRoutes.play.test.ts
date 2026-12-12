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
import { HtmlLocator, HtmlPlay } from 'effect/ui/html/testing';
import { Toaster } from 'effect/ui/kit';
import { TestHost } from 'effect/ui/testing';

import { type SessionState, WorkOSState } from '#domain/Session';
import { Session } from '#session/services/Session';

const signedOut: SessionState = {
  workos: WorkOSState.SignedOut(),
  convexAuthenticated: false,
};

const signedIn: SessionState = {
  workos: WorkOSState.SignedIn({
    user: {
      id: 'user_a',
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

/** A session fixed at `state`, over a Convex client whose queries never answer. */
const sessionAt = (state: SessionState) =>
  Layer.effectContext(
    Effect.gen(function* () {
      const ref = yield* SubscriptionRef.make(state);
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
            signOut: () => Effect.void,
            switchToOrganization: () => Effect.void,
          })
        )
      );
    })
  );

const AppUnderTest = SessionHost.pipe(
  Component.provide([Toaster.layer, Router.Replace.layer])
);

const at = (url: string, state: SessionState) =>
  sessionAt(state).pipe(
    Layer.provideMerge(Router.memory({ routes: AppRoute, url })),
    Layer.provideMerge(TestHost.layer())
  );

const mount = HtmlPlay.make(AppUnderTest, Router.props(AppRoute));

layer(at('/', signedOut), { buildPerTest: true })(
  'Landing, signed out',
  (it) => {
    it.effect('offers sign-in and sign-up back to /app', () =>
      Effect.gen(function* () {
        const play = yield* mount;

        yield* play
          .expect(HtmlLocator.role('link', { name: 'Crear cuenta' }))
          .toHaveAttribute('href', '/signup?returnTo=%2Fapp');
        yield* play
          .expect(HtmlLocator.role('link', { name: 'Abrir la app' }))
          .toBeAbsent();
      })
    );
  }
);

layer(at('/', signedIn), { buildPerTest: true })('Landing, signed in', (it) => {
  it.effect('offers to open the app instead', () =>
    Effect.gen(function* () {
      const play = yield* mount;

      yield* play
        .expect(HtmlLocator.role('link', { name: 'Abrir la app' }))
        .toHaveAttribute('href', '/app');
      yield* play
        .expect(HtmlLocator.role('link', { name: 'Crear cuenta' }))
        .toBeAbsent();
    })
  );
});

layer(at('/app/perfil', signedOut), { buildPerTest: true })(
  'A protected page, signed out',
  (it) => {
    it.effect('sends the visitor to sign in and back', () =>
      Effect.gen(function* () {
        const router = yield* Router.Router;
        const play = yield* mount;

        yield* play
          .expect(HtmlLocator.role('link', { name: 'Crear cuenta' }))
          .toBeAbsent();
        assert.strictEqual(
          router.location().url,
          '/signin?returnTo=%2Fapp%2Fperfil'
        );
      })
    );
  }
);

layer(at('/sandbox/default-error', signedOut), { buildPerTest: true })(
  'The route error sandbox',
  (it) => {
    it.effect('shows the route error screen', () =>
      Effect.gen(function* () {
        const play = yield* mount;

        yield* play
          .expect(HtmlLocator.role('heading', { name: 'Algo salió mal' }))
          .toExist();
        yield* play
          .expect(HtmlLocator.role('button', { name: 'Intentar de nuevo' }))
          .toExist();
      })
    );
  }
);

layer(at('/no-existe', signedOut), { buildPerTest: true })(
  'An unknown URL',
  (it) => {
    it.effect('shows Not Found', () =>
      Effect.gen(function* () {
        const play = yield* mount;

        yield* play
          .expect(HtmlLocator.role('paragraph'))
          .toHaveText('Not Found');
      })
    );
  }
);
