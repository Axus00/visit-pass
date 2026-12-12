// @vitest-environment happy-dom
// `ssr` hydrates the toast popover in a fresh document; happy-dom gives it a window, where jsdom needs a cross-realm iframe.
import { WebSocketClient } from '@confect/js';
import { assert, layer } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Stream from 'effect/Stream';
import * as SubscriptionRef from 'effect/SubscriptionRef';
import { Router } from 'effect/ui';
import { ssr } from 'effect/ui/html/testing';
import { TestHost } from 'effect/ui/testing';

import {
  type SessionState,
  WorkOSState,
  initialSessionState,
} from '#domain/Session';
import { Session } from '#session/services/Session';

import { appWithSession } from './App.ts';
import { AppRoute } from './routes.ts';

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

layer(
  Router.memory({ routes: AppRoute, url: '/' }).pipe(
    Layer.provideMerge(TestHost.layer())
  ),
  { buildPerTest: true }
)('The prerendered landing page', (it) => {
  it.effect(
    'hydrates the signed-out page, then offers the app once the session signs in',
    () =>
      Effect.gen(function* () {
        const state = yield* SubscriptionRef.make(initialSessionState);
        const client = {
          url: 'https://test.convex.cloud',
          setAuth: () => Effect.void,
          reactiveQueryResult: () => Stream.never,
        } as unknown as WebSocketClient.WebSocketClient;
        const session = Layer.succeed(
          Session,
          Session.of({
            changes: SubscriptionRef.changes(state),
            get: SubscriptionRef.get(state),
            signIn: () => Effect.void,
            signUp: () => Effect.void,
            signOut: () => Effect.void,
            switchToOrganization: () => Effect.void,
          })
        ).pipe(
          Layer.merge(Layer.succeed(WebSocketClient.WebSocketClient, client))
        );

        // Fails with `SsrError` unless the browser adopts every server node.
        const page = yield* ssr(
          appWithSession(session),
          Router.props(AppRoute),
          { static: true }
        );
        assert.include(page.adopted, '/SessionHost/App[app]');
        const { textContent } = page.container;
        assert.include(textContent, 'Crear cuenta');
        assert.notInclude(textContent, 'Abrir la app');

        yield* SubscriptionRef.set(state, signedIn);
        yield* TestHost.settle;

        assert.include(page.container.textContent, 'Abrir la app');
        assert.notInclude(page.container.textContent, 'Crear cuenta');
      })
  );
});
