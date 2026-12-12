import { NavigateToHref } from '#routes';
import { describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import { Component } from 'effect/ui';
import { HtmlScene } from 'effect/ui/html/testing';
import { Locator } from 'effect/ui/testing';

import { WorkOSState } from '#domain/Session';

import {
  HostedAuthRedirectMessage,
  HostedAuthRedirectNoDeps,
  OpenHostedAuth,
} from './HostedAuthRedirect.ts';

const user = {
  id: 'user_ana',
  email: 'ana@example.org',
  firstName: null,
  lastName: null,
  profilePictureUrl: null,
  lastSignInAt: null,
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const anonymous = HostedAuthRedirectMessage.ChangedSession({
  session: { workos: WorkOSState.SignedOut(), convexAuthenticated: false },
});

describe('HostedAuthRedirect', () => {
  it.effect('opens the hosted sign-in page once, with the return target', () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(HostedAuthRedirectNoDeps, {
        mode: 'signIn',
        returnTo: '/app/perfil',
      });
      s.expect(Locator.text('Preparando tu espacio'))
        .toExist()
        .subscription('session', anonymous)
        .expectExact(OpenHostedAuth)
        .resolve(OpenHostedAuth, Component.noop)
        .expect(Locator.text('Te estamos llevando al inicio de sesión'))
        .toExist()
        // A repeated anonymous state does not open the page again.
        .subscription('session', anonymous)
        .expectNone();
    })
  );

  it.effect('sends a signed-in visitor straight to the return target', () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(HostedAuthRedirectNoDeps, {
        mode: 'signUp',
        returnTo: '/app',
      });
      s.subscription(
        'session',
        HostedAuthRedirectMessage.ChangedSession({
          session: {
            workos: WorkOSState.SignedIn({ user, organizationId: null }),
            convexAuthenticated: true,
          },
        })
      )
        .expectExact(NavigateToHref)
        .resolve(NavigateToHref, 'navigated');
    })
  );
});
