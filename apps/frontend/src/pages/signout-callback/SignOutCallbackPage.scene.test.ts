import { describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import { Router } from 'effect/ui';
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing';
import { Locator } from 'effect/ui/testing';

import { WorkOSState } from '#domain/Session';

import {
  SignOutCallbackPageMessage,
  SignOutCallbackPageNoDeps,
} from './SignOutCallbackPage.ts';

const signedIn = WorkOSState.SignedIn({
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
});

describe('SignOutCallbackPage', () => {
  it.effect('shows the spinner while AuthKit loads', () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SignOutCallbackPageNoDeps, {});
      s.expect(Locator.text('Cerrando sesión')).toExist();
    })
  );

  it.effect('goes home once AuthKit reports no user', () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SignOutCallbackPageNoDeps, {});
      s.subscription(
        'session',
        SignOutCallbackPageMessage.ChangedWorkOS({
          workos: WorkOSState.SignedOut(),
        })
      )
        .expectExact(Router.Replace)
        .resolve(Router.Replace, 'navigated');
    })
  );

  it.effect('offers to retry when the WorkOS session is still active', () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(SignOutCallbackPageNoDeps, {});
      s.subscription(
        'session',
        SignOutCallbackPageMessage.ChangedWorkOS({ workos: signedIn })
      )
        .expect(
          HtmlLocator.role('heading', { name: 'No se pudo cerrar la sesión' })
        )
        .toExist()
        .expect(HtmlLocator.role('link', { name: 'Volver a cerrar sesión' }))
        .toHaveAttribute('href', '/signout')
        .expectNone();
    })
  );
});
