import { SessionHost } from '#App';
import { AppRoute } from '#routes';
import { assert, layer } from '@effect/vitest';
import * as Context from 'effect/Context';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Result from 'effect/Result';
import * as Stream from 'effect/Stream';
import { TestClock } from 'effect/testing';
import { Component, Router } from 'effect/ui';
import { HtmlLocator, HtmlPlay } from 'effect/ui/html/testing';
import { Locator, TestHost } from 'effect/ui/testing';

import { FakeConvex, fakeConvexLayer } from '#common/testing/FakeConvex';
import { type SessionState, WorkOSState } from '#domain/Session';
import { Session } from '#session/services/Session';

const NOW = Date.UTC(2026, 0, 15);
const DAY_MS = 24 * 60 * 60 * 1000;

const signedIn: SessionState = {
  workos: WorkOSState.SignedIn({
    user: {
      id: 'user_a',
      email: 'ana@example.org',
      firstName: 'Ana',
      lastName: 'Pérez',
      profilePictureUrl: null,
      lastSignInAt: null,
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    organizationId: 'org_Altos',
  }),
  convexAuthenticated: true,
};

const sessionLayer = Layer.succeedContext(
  Context.make(
    Session,
    Session.of({
      changes: Stream.make(signedIn),
      get: Effect.succeed(signedIn),
      signIn: () => Effect.void,
      signUp: () => Effect.void,
      signOut: () => Effect.void,
      switchToOrganization: () => Effect.void,
    })
  )
);

/** Ana in Altos with `role`, and empty Membresías and Apartamentos lists. */
const accessAs = (role: 'administrator' | 'resident') =>
  Effect.gen(function* () {
    yield* TestClock.setTime(NOW);
    const convex = yield* FakeConvex;
    yield* convex.push(
      'memberships:myAccess',
      Result.succeed({
        email: 'ana@example.org',
        units: [
          {
            residentialUnit: {
              _id: 'unit_Altos',
              _creationTime: 0,
              name: 'Altos',
              slug: 'altos',
              groupingWord: 'torre',
              externalOrganizationId: 'org_Altos',
            },
            memberships: [
              {
                _id: `membership_${role}`,
                role,
                apartment:
                  role === 'resident' ? { grouping: '3', number: '501' } : null,
              },
            ],
          },
        ],
        pendingInvitations: [],
      })
    );
    yield* convex.push('memberships:list', Result.succeed([]));
    yield* convex.push('apartments:list', Result.succeed([]));
    return convex;
  });

const AppUnderTest = SessionHost.pipe(
  Component.provide([Router.Replace.layer])
);

const mount = HtmlPlay.make(AppUnderTest, Router.props(AppRoute));

const tab = (name: string) => HtmlLocator.role('tab', { name });
const heading = (name: string) =>
  HtmlLocator.role('heading', { level: 1, name });
const overview = Locator.text('Panel del Administrador');

layer(
  sessionLayer.pipe(
    Layer.provideMerge(fakeConvexLayer),
    Layer.provideMerge(Router.memory({ routes: AppRoute, url: '/app' })),
    Layer.provideMerge(TestHost.layer())
  ),
  { buildPerTest: true }
)('Workspace sections', (it) => {
  it.effect('gives each tab its own URL and shows only its section', () =>
    Effect.gen(function* () {
      yield* accessAs('administrator');
      const router = yield* Router.Router;
      const play = yield* mount;

      yield* play.expect(overview).toExist();
      yield* play.expect(HtmlLocator.role('tabpanel')).toHaveCount(1);

      // jsdom never ends the leaving panel's exit; a browser ends it on the
      // next frame, and `data-ending-style:hidden` hides it until then.
      for (const [name, url] of [
        ['Membresías', '/app/membresias'],
        ['Apartamentos', '/app/apartamentos'],
        ['Ajustes', '/app/ajustes'],
      ] as const) {
        yield* play.click(tab(name));
        assert.strictEqual(router.location().url, url);
        yield* play.expect(tab(name)).toHaveAttribute('aria-selected', 'true');
        yield* play.expect(heading(name)).toExist();
      }

      yield* play.click(tab('Inicio'));
      assert.strictEqual(router.location().url, '/app');
      yield* play
        .expect(tab('Inicio'))
        .toHaveAttribute('aria-selected', 'true');
    })
  );

  it.effect('returns to the previous section on Back', () =>
    Effect.gen(function* () {
      yield* accessAs('administrator');
      const router = yield* Router.Router;
      const play = yield* mount;

      yield* play.click(tab('Membresías'));
      yield* play.click(tab('Apartamentos'));
      yield* play.expect(heading('Apartamentos')).toExist();

      yield* router.back;
      assert.strictEqual(router.location().url, '/app/membresias');
      yield* play
        .expect(tab('Membresías'))
        .toHaveAttribute('aria-selected', 'true');

      yield* router.back;
      assert.strictEqual(router.location().url, '/app');
      yield* play
        .expect(tab('Inicio'))
        .toHaveAttribute('aria-selected', 'true');
    })
  );

  it.effect("opens Membresías from Inicio's Ver todas", () =>
    Effect.gen(function* () {
      const convex = yield* accessAs('administrator');
      yield* convex.push(
        'memberships:list',
        Result.succeed([
          {
            _id: 'm_rosa',
            role: 'resident',
            name: 'Rosa',
            email: 'rosa@example.org',
            status: 'pending',
            invitedAt: 0,
            invitationExpiresAt: NOW - DAY_MS,
            invitationDelivery: 'sent',
            apartment: { grouping: '3', number: '501' },
          },
        ])
      );
      const router = yield* Router.Router;
      const play = yield* mount;

      yield* play.expect(Locator.text('Rosa')).toBeAbsent();
      yield* play.click(HtmlLocator.role('button', { name: 'Ver todas' }));

      assert.strictEqual(router.location().url, '/app/membresias');
      yield* play
        .expect(tab('Membresías'))
        .toHaveAttribute('aria-selected', 'true');
      // The Membresías section keeps the expired Invitación in its history.
      yield* play.expect(Locator.text('Rosa')).toExist();
      yield* play.expect(Locator.text('Caducada')).toExist();
    })
  );
});

layer(
  sessionLayer.pipe(
    Layer.provideMerge(fakeConvexLayer),
    Layer.provideMerge(
      Router.memory({ routes: AppRoute, url: '/app/apartamentos' })
    ),
    Layer.provideMerge(TestHost.layer())
  ),
  { buildPerTest: true }
)('A section URL', (it) => {
  it.effect('opens that section for an Administrador', () =>
    Effect.gen(function* () {
      yield* accessAs('administrator');
      const router = yield* Router.Router;
      const play = yield* mount;

      yield* play.expect(heading('Apartamentos')).toExist();
      yield* play
        .expect(tab('Apartamentos'))
        .toHaveAttribute('aria-selected', 'true');
      assert.strictEqual(router.location().url, '/app/apartamentos');
    })
  );

  it.effect('lands anyone else on Inicio, replacing the entry', () =>
    Effect.gen(function* () {
      yield* accessAs('resident');
      const router = yield* Router.Router;
      const play = yield* mount;

      yield* play
        .expect(Locator.text('Residente · Torre 3 · Apto 501'))
        .toExist();
      assert.strictEqual(router.location().url, '/app');
      assert.strictEqual(router.location().action, 'replace');
      assert.strictEqual(router.location().index, 0);
    })
  );

  it.effect('lands a Usuario with no unit on Inicio, replacing the entry', () =>
    Effect.gen(function* () {
      const convex = yield* FakeConvex;
      yield* convex.push(
        'memberships:myAccess',
        Result.succeed({
          email: 'ana@example.org',
          units: [],
          pendingInvitations: [],
        })
      );
      const router = yield* Router.Router;
      const play = yield* mount;

      yield* play.expect(Locator.text('Sin Unidades residenciales')).toExist();
      assert.strictEqual(router.location().url, '/app');
      assert.strictEqual(router.location().action, 'replace');
      assert.strictEqual(router.location().index, 0);
    })
  );
});
