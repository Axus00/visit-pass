import { AppRoute } from '#routes';
import { assert, layer } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Result from 'effect/Result';
import * as Stream from 'effect/Stream';
import { Component, Router } from 'effect/ui';
import { HtmlLocator, HtmlPlay, TestImages } from 'effect/ui/html/testing';
import { Locator, TestHost } from 'effect/ui/testing';

import { FakeConvex, fakeConvexLayer } from '#common/testing/FakeConvex';
import { initialSessionState } from '#domain/Session';
import { Session } from '#session/services/Session';
import { Theme } from '#shell/theme/Theme';

import { ProfilePage } from './ProfilePage.ts';

const LAST_SIGN_IN = Date.UTC(2026, 0, 15, 17, 30);

const user = {
  id: 'user_a',
  email: 'ana@example.org',
  firstName: 'Ana',
  lastName: 'Pérez',
  profilePictureUrl: null,
  lastSignInAt: null,
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const unit = (name: string) => ({
  residentialUnit: {
    _id: `unit_${name}`,
    _creationTime: 0,
    name,
    slug: name.toLowerCase(),
    groupingWord: 'torre',
    externalOrganizationId: `org_${name}`,
  },
  memberships: [
    {
      _id: `membership_${name}`,
      role: 'resident',
      apartment: { grouping: '3', number: '501' },
    },
  ],
});

const switched: Array<string> = [];

const sessionLayer = Layer.succeed(
  Session,
  Session.of({
    changes: Stream.make(initialSessionState),
    get: Effect.succeed(initialSessionState),
    signIn: () => Effect.void,
    signUp: () => Effect.void,
    signOut: () => Effect.void,
    switchToOrganization: (organizationId: string) =>
      Effect.sync(() => {
        switched.push(organizationId);
      }),
  })
);

const PageUnderTest = ProfilePage.pipe(Component.provide(Theme.layer));

const testLayer = sessionLayer.pipe(
  Layer.provideMerge(fakeConvexLayer),
  Layer.provideMerge(Router.memory({ routes: AppRoute, url: '/app/perfil' })),
  Layer.provideMerge(TestHost.layer()),
  Layer.provideMerge(TestImages.layer)
);

const pushAccess = Effect.gen(function* () {
  const convex = yield* FakeConvex;
  yield* convex.push(
    'memberships:myAccess',
    Result.succeed({
      email: 'ana@example.org',
      units: [unit('Altos'), unit('Bosque')],
      pendingInvitations: [],
    })
  );
  yield* convex.push(
    'users:me',
    Result.succeed({
      _id: 'u1',
      _creationTime: 0,
      externalId: 'user_a',
      email: 'ana@example.org',
      firstName: 'Ana',
      lastName: 'Pérez',
      lastSignInAt: LAST_SIGN_IN,
    })
  );
  return convex;
});

const enterFor = (unitId: string) =>
  Locator.and(
    HtmlLocator.role('button', { name: 'Entrar' }),
    Locator.attr('aria-describedby', unitId)
  );

layer(testLayer, { buildPerTest: true })('ProfilePage', (it) => {
  for (const status of ['failed', 'loaded'] as const) {
    it.effect(`shows the correct avatar for a ${status} profile image`, () =>
      Effect.gen(function* () {
        yield* pushAccess;
        const photo = { src: '/ana.jpg', referrerPolicy: 'no-referrer' };
        const play = yield* HtmlPlay.make(PageUnderTest, {
          organizationId: 'org_Altos',
          user: { ...user, profilePictureUrl: photo.src },
        });
        const initials = Locator.text('AP');
        const image = HtmlLocator.role('img', { name: 'Ana Pérez' });
        yield* play.expect(initials).toExist();
        if (status === 'failed') {
          yield* TestImages.fail(photo);
          yield* TestHost.settle;
          yield* play.expect(initials).toExist();
          yield* play.expect(image).toBeAbsent();
          return;
        }
        yield* TestImages.load(photo);
        yield* TestHost.settle;
        yield* play.expect(initials).toBeAbsent();
        yield* play.expect(image).toHaveAttribute('src', photo.src);
      })
    );
  }

  it.effect('shows who is signed in and when they last signed in', () =>
    Effect.gen(function* () {
      yield* pushAccess;
      const play = yield* HtmlPlay.make(PageUnderTest, {
        organizationId: 'org_Altos',
        user,
      });

      yield* play
        .expect(HtmlLocator.role('heading', { name: 'Mi perfil' }))
        .toExist();
      yield* play.expect(Locator.text('Ana Pérez')).toExist();
      const lastSignIn = new Intl.DateTimeFormat('es-CO', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(LAST_SIGN_IN);
      yield* play
        .expect(Locator.text(`Último inicio de sesión: ${lastSignIn}`))
        .toExist();
      yield* play
        .expect(HtmlLocator.role('link', { name: 'Cerrar sesión' }))
        .toHaveAttribute('href', '/signout');
    })
  );

  it.effect('opens /app for the unit the session is already in', () =>
    Effect.gen(function* () {
      const convex = yield* pushAccess;
      const router = yield* Router.Router;
      const play = yield* HtmlPlay.make(PageUnderTest, {
        organizationId: 'org_Altos',
        user,
      });

      yield* play.click(enterFor('unit_Altos'));
      yield* play.expect(enterFor('unit_Altos')).toBeDisabled(false);

      assert.strictEqual(router.location().url, '/app');
      assert.deepStrictEqual(convex.calls(), []);
    })
  );

  it.effect('enters another unit first, then opens /app in it', () =>
    Effect.gen(function* () {
      const convex = yield* pushAccess;
      const router = yield* Router.Router;
      convex.answer(
        'memberships:ensureUnitAccess',
        Effect.succeed('org_Bosque')
      );
      switched.length = 0;
      const play = yield* HtmlPlay.make(PageUnderTest, {
        organizationId: 'org_Altos',
        user,
      });

      yield* play.click(enterFor('unit_Bosque'));
      yield* play.expect(enterFor('unit_Bosque')).toBeDisabled(false);

      assert.deepStrictEqual(convex.calls(), [
        {
          name: 'memberships:ensureUnitAccess',
          args: { residentialUnitId: 'unit_Bosque' },
        },
      ]);
      assert.deepStrictEqual(switched, ['org_Bosque']);
      assert.strictEqual(router.location().url, '/app');
    })
  );

  it.effect('chooses and keeps the appearance', () =>
    Effect.gen(function* () {
      yield* pushAccess;
      const play = yield* HtmlPlay.make(PageUnderTest, {
        organizationId: 'org_Altos',
        user,
      });
      const dark = HtmlLocator.role('button', { name: 'Oscuro' });

      yield* play
        .expect(HtmlLocator.role('group', { name: 'Apariencia' }))
        .toExist();
      yield* play.click(dark);
      yield* play.expect(dark).toHaveAttribute('aria-pressed', 'true');

      assert.strictEqual(localStorage.getItem('visit-pass:theme'), 'dark');
      assert.isTrue(document.documentElement.classList.contains('dark'));
      localStorage.clear();
      document.documentElement.classList.remove('dark');
    })
  );
});
