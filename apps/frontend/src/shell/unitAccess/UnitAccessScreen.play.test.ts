import { AppRoute } from '#routes';
import { assert, layer } from '@effect/vitest';
import * as Context from 'effect/Context';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';
import * as Stream from 'effect/Stream';
import { TestClock } from 'effect/testing';
import { Component, Router } from 'effect/ui';
import { HtmlLocator, HtmlPlay } from 'effect/ui/html/testing';
import { Locator, TestHost } from 'effect/ui/testing';

import * as MembershipsShared from '@repo/backend/shared/memberships';

import { ApartmentsFeaturesLive } from '#apartments/index';
import { FakeConvex, fakeConvexLayer } from '#common/testing/FakeConvex';
import { initialSessionState } from '#domain/Session';
import { MembershipsFeaturesLive } from '#memberships/index';
import { Session } from '#session/services/Session';
import { Theme } from '#shell/theme/Theme';

import { UnitAccessScreen } from './UnitAccessScreen.ts';

const NOW = Date.UTC(2026, 0, 15);
const DAY_MS = 24 * 60 * 60 * 1000;

const user = {
  id: 'user_a',
  email: 'ana@example.org',
  firstName: 'Ana',
  lastName: 'Pérez',
  profilePictureUrl: null,
  lastSignInAt: null,
  updatedAt: '2026-01-01T00:00:00.000Z',
};

type Role = 'resident' | 'gatekeeper' | 'administrator';

const unit = (name: string, roles: ReadonlyArray<Role>) => ({
  residentialUnit: {
    _id: `unit_${name}`,
    _creationTime: 0,
    name,
    slug: name.toLowerCase(),
    groupingWord: 'torre',
    externalOrganizationId: `org_${name}`,
  },
  memberships: roles.map((role) => ({
    _id: `membership_${name}_${role}`,
    role,
    apartment: role === 'resident' ? { grouping: '3', number: '501' } : null,
  })),
});

const access = (fields: {
  readonly units?: ReadonlyArray<ReturnType<typeof unit>>;
}) => ({
  email: 'ana@example.org',
  units: fields.units ?? [],
  pendingInvitations: [],
});

const listed = (
  id: string,
  name: string,
  invitationExpiresAt: number,
  status: 'pending' | 'active'
) => ({
  _id: id,
  role: 'resident',
  name,
  email: `${name.toLowerCase()}@example.org`,
  status,
  invitedAt: 0,
  invitationExpiresAt,
  invitationDelivery: 'sent',
  apartment: { grouping: '3', number: '501' },
});

const apartment = (id: string, number: string, deactivatedAt?: number) => ({
  _id: id,
  _creationTime: 0,
  residentialUnitId: 'unit_Altos',
  grouping: null,
  number,
  ...(Predicate.isUndefined(deactivatedAt) ? {} : { deactivatedAt }),
});

/** Records each switch with how many Convex calls preceded it. */
class Switches extends Context.Service<
  Switches,
  {
    readonly all: () => ReadonlyArray<{
      readonly organizationId: string;
      readonly callsBefore: ReadonlyArray<string>;
    }>;
  }
>()('test/Switches') {}

const sessionLayer = Layer.effectContext(
  Effect.gen(function* () {
    const convex = yield* FakeConvex;
    const switches: Array<{
      organizationId: string;
      callsBefore: ReadonlyArray<string>;
    }> = [];
    const session = Session.of({
      changes: Stream.make(initialSessionState),
      get: Effect.succeed(initialSessionState),
      signIn: () => Effect.void,
      signUp: () => Effect.void,
      signOut: () => Effect.void,
      switchToOrganization: (organizationId: string) =>
        Effect.sync(() => {
          switches.push({
            organizationId,
            callsBefore: convex.calls().map(({ name }) => name),
          });
        }),
    });
    return Context.make(Session, session).pipe(
      Context.add(Switches, { all: () => [...switches] })
    );
  })
);

const ScreenUnderTest = UnitAccessScreen.pipe(
  Component.provide([
    Theme.layer,
    MembershipsFeaturesLive,
    ApartmentsFeaturesLive,
  ])
);

const testLayer = sessionLayer.pipe(
  Layer.provideMerge(fakeConvexLayer),
  Layer.provideMerge(Router.memory({ routes: AppRoute, url: '/app' })),
  Layer.provideMerge(TestHost.layer())
);

const ensure = 'memberships:ensureUnitAccess';
const enter = HtmlLocator.role('button', { name: 'Entrar' });
const membershipsTab = HtmlLocator.role('tab', { name: 'Membresías' });

const mount = (organizationId: string | null) =>
  HtmlPlay.make(ScreenUnderTest, { organizationId, user, mobile: false });

layer(testLayer, { buildPerTest: true })('UnitAccessScreen', (it) => {
  it.effect('waits while the account is not yet synced', () =>
    Effect.gen(function* () {
      const convex = yield* FakeConvex;
      yield* convex.push('memberships:myAccess', Result.succeed(null));
      const play = yield* mount(null);

      yield* play
        .expect(HtmlLocator.role('status'))
        .toHaveText('Sincronizando tu cuenta…');
    })
  );

  it.effect(
    "shows the session's email when the Usuario has no Unidades residenciales",
    () =>
      Effect.gen(function* () {
        const convex = yield* FakeConvex;
        yield* convex.push('memberships:myAccess', Result.succeed(access({})));
        const play = yield* mount(null);

        yield* play
          .expect(Locator.text('Sin Unidades residenciales'))
          .toExist();
        yield* play.expect(Locator.text('ana@example.org')).toExist();
        assert.deepStrictEqual(convex.calls(), []);
      })
  );

  it.effect(
    'tells a typed refusal of the access query apart from a failed page',
    () =>
      Effect.gen(function* () {
        const convex = yield* FakeConvex;
        yield* convex.push(
          'memberships:myAccess',
          Result.fail({ _tag: 'Memberships/MembershipRequiredError' })
        );
        const play = yield* mount(null);

        yield* play
          .expect(HtmlLocator.role('alert'))
          .toHaveText(/No pudimos consultar tus accesos/);
      })
  );

  it.effect(
    'enters the only unit once, syncing access before switching the session',
    () =>
      Effect.gen(function* () {
        const convex = yield* FakeConvex;
        const switches = yield* Switches;
        convex.answer(ensure, Effect.succeed('org_Altos'));
        yield* convex.push(
          'memberships:myAccess',
          Result.succeed(access({ units: [unit('Altos', ['gatekeeper'])] }))
        );
        const play = yield* mount(null);

        yield* play.expect(enter).toBeDisabled(false);
        assert.deepStrictEqual(convex.calls(), [
          { name: ensure, args: { residentialUnitId: 'unit_Altos' } },
        ]);
        assert.deepStrictEqual(switches.all(), [
          { organizationId: 'org_Altos', callsBefore: [ensure] },
        ]);
      })
  );

  it.effect(
    'keeps the session where it is when access to the unit cannot be synced',
    () =>
      Effect.gen(function* () {
        const convex = yield* FakeConvex;
        const switches = yield* Switches;
        convex.answer(
          ensure,
          Effect.fail(new MembershipsShared.MembershipRequiredError())
        );
        yield* convex.push(
          'memberships:myAccess',
          Result.succeed(access({ units: [unit('Altos', ['gatekeeper'])] }))
        );
        const play = yield* mount(null);

        yield* play.expect(enter).toBeDisabled(false);
        assert.strictEqual(convex.calls().length, 1);
        assert.deepStrictEqual(switches.all(), []);
        assert.deepStrictEqual(
          convex.toasts().map(({ type, title }) => ({ type, title })),
          [
            {
              type: 'error',
              title:
                'No tienes una Membresía activa en esta Unidad residencial.',
            },
          ]
        );
      })
  );

  it.effect(
    'lets a Usuario with several units choose instead of entering one for them',
    () =>
      Effect.gen(function* () {
        const convex = yield* FakeConvex;
        const switches = yield* Switches;
        convex.answer(ensure, Effect.succeed('org_Bosque'));
        yield* convex.push(
          'memberships:myAccess',
          Result.succeed(
            access({
              units: [
                unit('Altos', ['gatekeeper']),
                unit('Bosque', ['resident']),
              ],
            })
          )
        );
        const play = yield* mount(null);

        yield* play.expect(enter).toHaveCount(2);
        assert.deepStrictEqual(convex.calls(), []);

        yield* play.click(
          // Each Entrar is described by its card.
          Locator.and(enter, Locator.attr('aria-describedby', 'unit_Bosque'))
        );
        yield* play.expect(enter).toHaveCount(2);
        assert.deepStrictEqual(convex.calls(), [
          { name: ensure, args: { residentialUnitId: 'unit_Bosque' } },
        ]);
        assert.deepStrictEqual(
          switches.all().map(({ organizationId }) => organizationId),
          ['org_Bosque']
        );
      })
  );

  it.effect('switches from the active unit to the one picked', () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const convex = yield* FakeConvex;
      const switches = yield* Switches;
      convex.answer(ensure, Effect.succeed('org_Bosque'));
      yield* convex.push(
        'memberships:myAccess',
        Result.succeed(
          access({
            units: [
              unit('Altos', ['administrator']),
              unit('Bosque', ['resident']),
            ],
          })
        )
      );
      const play = yield* mount('org_Altos');

      yield* play.click(
        HtmlLocator.role('button', { name: 'Cambiar de Unidad residencial' })
      );
      yield* play.click(HtmlLocator.role('menuitem', { name: /Bosque/ }));

      assert.deepStrictEqual(convex.calls(), [
        { name: ensure, args: { residentialUnitId: 'unit_Bosque' } },
      ]);
      assert.deepStrictEqual(
        switches.all().map(({ organizationId }) => organizationId),
        ['org_Bosque']
      );
    })
  );

  it.effect(
    'shows only the Roles of a member who is not Administrador of the active unit',
    () =>
      Effect.gen(function* () {
        const convex = yield* FakeConvex;
        yield* convex.push(
          'memberships:myAccess',
          Result.succeed(access({ units: [unit('Altos', ['resident'])] }))
        );
        const play = yield* mount('org_Altos');

        yield* play
          .expect(HtmlLocator.role('heading', { name: 'Altos' }))
          .toExist();
        yield* play
          .expect(Locator.text('Residente · Torre 3 · Apto 501'))
          .toExist();
        yield* play.expect(membershipsTab).toBeAbsent();
        yield* play
          .expect(
            HtmlLocator.role('button', {
              name: 'Cambiar de Unidad residencial',
            })
          )
          .toBeAbsent();
        assert.deepStrictEqual(convex.calls(), []);
      })
  );

  it.effect(
    'gives the Administrador of the active unit the workspace sections',
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        const convex = yield* FakeConvex;
        yield* convex.push(
          'memberships:myAccess',
          Result.succeed(access({ units: [unit('Altos', ['administrator'])] }))
        );
        const play = yield* mount('org_Altos');

        yield* play
          .expect(HtmlLocator.role('tablist', { name: 'Navegación principal' }))
          .toExist();
        yield* play.expect(membershipsTab).toExist();
        yield* play
          .expect(HtmlLocator.role('tab', { name: 'Apartamentos' }))
          .toExist();
        yield* play
          .expect(HtmlLocator.role('tab', { name: 'Inicio' }))
          .toHaveAttribute('aria-selected', 'true');
      })
  );

  it.effect('presents only the chosen section', () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const convex = yield* FakeConvex;
      yield* convex.push(
        'memberships:myAccess',
        Result.succeed(access({ units: [unit('Altos', ['administrator'])] }))
      );
      yield* convex.push('memberships:list', Result.succeed([]));
      yield* convex.push('apartments:list', Result.succeed([]));
      const play = yield* mount('org_Altos');
      const panel = HtmlLocator.role('tabpanel');
      const heading = (name: string) =>
        HtmlLocator.role('heading', { level: 1, name });

      const overview = Locator.text('Panel del Administrador');

      yield* play.expect(panel).toHaveCount(1);
      yield* play.expect(overview).toExist();

      // jsdom never ends the leaving panel's exit; a browser ends it on the
      // next frame, and `data-ending-style:hidden` hides it until then.
      yield* play.click(membershipsTab);
      yield* play.expect(heading('Membresías')).toExist();
    })
  );

  it.effect(
    'keeps expired Invitaciones and deactivated Apartamentos out of Inicio',
    () =>
      Effect.gen(function* () {
        yield* TestClock.setTime(NOW);
        const convex = yield* FakeConvex;
        yield* convex.push(
          'memberships:myAccess',
          Result.succeed(access({ units: [unit('Altos', ['administrator'])] }))
        );
        yield* convex.push(
          'memberships:list',
          Result.succeed([
            listed('m_rosa', 'Rosa', NOW - DAY_MS, 'pending'),
            listed('m_luis', 'Luis', NOW + DAY_MS, 'pending'),
          ])
        );
        yield* convex.push(
          'apartments:list',
          Result.succeed([
            apartment('a_old', '102', 1),
            apartment('a_current', '103'),
          ])
        );
        const play = yield* mount('org_Altos');

        yield* play.expect(Locator.text('Luis')).toExist();
        yield* play.expect(Locator.text('Rosa')).toBeAbsent();
        yield* play.expect(Locator.text('Apto 103')).toExist();
        yield* play.expect(Locator.text('Apto 102')).toBeAbsent();

        yield* play.click(HtmlLocator.role('button', { name: 'Ver todas' }));
        yield* play
          .expect(membershipsTab)
          .toHaveAttribute('aria-selected', 'true');
        // The Membresías section keeps the expired Invitación in its history.
        yield* play.expect(Locator.text('Rosa')).toExist();
        yield* play.expect(Locator.text('Caducada')).toExist();
      })
  );
});
