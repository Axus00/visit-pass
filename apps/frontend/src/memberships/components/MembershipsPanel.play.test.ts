import { assert, layer } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import { TestClock } from 'effect/testing';
import { Component } from 'effect/ui';
import { HtmlLocator, HtmlPlay } from 'effect/ui/html/testing';
import { Locator, TestHost } from 'effect/ui/testing';
import { afterEach, vi } from 'vitest';

import * as MembershipsShared from '@repo/backend/shared/memberships';

import { ApartmentList } from '#apartments/queries/ApartmentList';
import { FakeConvex, fakeConvexLayer } from '#common/testing/FakeConvex';
import { MembershipList } from '#memberships/queries/MembershipList';

import { InviteMembershipCall } from './InviteMembership.ts';
import {
  CopyAppLink,
  ResendInvitation,
  UpdateOccupancyType,
} from './MembershipListItem.ts';
import {
  MembershipsPanelNoDeps,
  RemoveMembership,
} from './MembershipsPanel.ts';

const NOW = Date.UTC(2026, 0, 15);
const DAY_MS = 24 * 60 * 60 * 1000;

const summary = (fields: Record<string, unknown>) =>
  Result.getOrThrow(
    Schema.decodeUnknownResult(MembershipsShared.MembershipSummary)({
      role: 'gatekeeper',
      status: 'pending',
      email: `${String(fields['name']).toLowerCase()}@example.org`,
      apartment: null,
      invitedAt: NOW - DAY_MS,
      invitationExpiresAt: NOW + DAY_MS,
      invitationDelivery: 'skipped',
      ...fields,
    })
  );

const rosa = summary({ _id: 'm_rosa', name: 'Rosa', invitedAt: NOW - 1 });
const ana = summary({
  _id: 'm_ana',
  name: 'Ana',
  invitationExpiresAt: NOW,
  invitationDelivery: 'sent',
});
const luis = summary({
  _id: 'm_luis',
  name: 'Luis',
  role: 'administrator',
  status: 'active',
  acceptedAt: NOW - DAY_MS,
});
const carlos = summary({
  _id: 'm_carlos',
  name: 'Carlos',
  role: 'resident',
  status: 'active',
  occupancyType: 'tenant',
  apartment: { grouping: '2', number: '101' },
  acceptedAt: NOW - DAY_MS,
});
const valentina = summary({
  _id: 'm_valentina',
  name: 'Valentina',
  role: 'resident',
  status: 'revoked',
  occupancyType: 'owner',
  apartment: { grouping: '1', number: '202' },
  revokedAt: NOW - 1,
});

const MembershipsPanelTest = MembershipsPanelNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      RemoveMembership.layer,
      MembershipList.layer,
      ApartmentList.layer,
      InviteMembershipCall.layer,
      ResendInvitation.layer,
      UpdateOccupancyType.layer,
      CopyAppLink.layer
    )
  )
);

const testLayer = fakeConvexLayer.pipe(Layer.provideMerge(TestHost.layer()));

const mount = (
  memberships: ReadonlyArray<MembershipsShared.MembershipSummary>
) =>
  Effect.gen(function* () {
    yield* TestClock.setTime(NOW);
    const convex = yield* FakeConvex;
    const play = yield* HtmlPlay.make(MembershipsPanelTest, {
      groupingWord: 'torre',
      ownMembershipIds: [luis._id],
      mobile: false,
    });
    yield* convex.push('memberships:list', Result.succeed(memberships));
    return play;
  });

const toasts = Effect.gen(function* () {
  const convex = yield* FakeConvex;
  return convex.toasts().map(({ type, title }) => ({ type, title }));
});

const tab = (name: string) => HtmlLocator.role('tab', { name });
const button = (name: string) => HtmlLocator.role('button', { name });
const inDialog = (name: string, locator: Locator.Locator) =>
  Locator.inside(HtmlLocator.role('dialog', { name }), locator);

afterEach(() => {
  vi.unstubAllGlobals();
});

layer(testLayer, { buildPerTest: true })('MembershipsPanel', (it) => {
  it.effect(
    'combines role and expiry filters and resets both from the empty state',
    () =>
      Effect.gen(function* () {
        const play = yield* mount([rosa, ana, luis]);

        yield* play.expect(Locator.text('Luis')).toExist();
        yield* play.click(tab('Porteros'));
        yield* play.expect(Locator.text('Luis')).toBeAbsent();
        yield* play.click(HtmlLocator.role('combobox', { name: 'Estado' }));
        yield* play.click(HtmlLocator.role('option', { name: 'Caducadas' }));
        yield* play.expect(Locator.text('Ana')).toExist();
        yield* play.expect(Locator.text('Rosa')).toBeAbsent();

        yield* play.click(tab('Administradores'));
        yield* play
          .expect(Locator.text('No hay Membresías con estos filtros'))
          .toExist();
        yield* play.click(button('Limpiar filtros'));
        yield* play.expect(Locator.text('Luis')).toExist();
        yield* play.expect(Locator.text('Rosa')).toExist();
        yield* play.expect(Locator.text('Ana')).toExist();
        yield* play
          .expect(HtmlLocator.role('combobox', { name: 'Estado' }))
          .toHaveText(/Todos los estados/);
        yield* play
          .expect(tab('Todas'))
          .toHaveAttribute('aria-selected', 'true');
      })
  );

  it.effect(
    'marks the Administrador’s own Membresía and offers no Revocar on it',
    () =>
      Effect.gen(function* () {
        const play = yield* mount([luis, carlos]);

        yield* play.expect(Locator.text('Tú', { exact: true })).toExist();
        // Only Carlos's row offers Revocar: a second match would fail the click.
        yield* play.click(button('Revocar'));
        yield* play
          .expect(HtmlLocator.role('dialog', { name: 'Revocar Membresía' }))
          .toExist();
      })
  );

  it.effect(
    'keeps a revoked Membresía’s name, marked, with no actions, after the others',
    () =>
      Effect.gen(function* () {
        const play = yield* mount([valentina, carlos]);

        yield* play.expect(Locator.text('Valentina (revocada)')).toExist();
        const names = play.root
          .all(HtmlLocator.role('listitem'))
          .map((row) => Locator.textOf(row));
        assert.lengthOf(names, 2);
        assert.include(names[0], 'Carlos');
        assert.include(names[1], 'Valentina (revocada)');
        yield* play.expect(button('Revocar')).toExist();
      })
  );

  it.effect(
    'offers only a generic app link for the unexpired Invitación without email',
    () =>
      Effect.gen(function* () {
        const writeText = vi.fn(() => Promise.resolve());
        vi.stubGlobal('navigator', { clipboard: { writeText } });
        const play = yield* mount([rosa, ana]);

        // Ana's Invitación caducó, so only Rosa's row offers the link.
        yield* play.click(button('Copiar enlace'));
        yield* play.expect(button('Copiar enlace')).toBeDisabled(false);

        assert.deepStrictEqual(writeText.mock.calls, [
          [`${globalThis.location.origin}/app`],
        ]);
        assert.deepStrictEqual(yield* toasts, [
          { type: 'success', title: 'Enlace de la app copiado.' },
        ]);
      })
  );

  it.effect('shows the link to share when the clipboard refuses it', () =>
    Effect.gen(function* () {
      vi.stubGlobal('navigator', {
        clipboard: { writeText: () => Promise.reject(new Error('denied')) },
      });
      const play = yield* mount([rosa]);

      yield* play.click(button('Copiar enlace'));
      yield* play.expect(button('Copiar enlace')).toBeDisabled(false);

      const convex = yield* FakeConvex;
      assert.deepStrictEqual(convex.toasts(), [
        {
          type: 'info',
          title: 'Comparte este enlace',
          description: `${globalThis.location.origin}/app`,
        },
      ]);
    })
  );

  it.effect(
    'withdraws an Invitación once after confirmation, ignoring Ctrl+Enter while it runs',
    () =>
      Effect.gen(function* () {
        const convex = yield* FakeConvex;
        yield* convex.hold('memberships:withdrawInvitation');
        const play = yield* mount([rosa, luis]);
        const dialog = HtmlLocator.role('dialog', {
          name: 'Retirar Invitación',
        });
        const confirm = inDialog('Retirar Invitación', button('Retirar'));

        yield* play.click(button('Retirar'));
        yield* play
          .expect(
            Locator.text(
              'Si retiras la Invitación, rosa@example.org ya no podrá aceptarla.'
            )
          )
          .toExist();
        assert.deepStrictEqual(convex.calls(), []);
        yield* play.click(confirm);
        yield* play.expect(confirm).toBeDisabled();
        yield* play
          .expect(inDialog('Retirar Invitación', button('Cancelar')))
          .toBeDisabled();
        yield* play.keydown(Locator.tag('form'), 'Enter', { ctrl: true });
        assert.deepStrictEqual(convex.calls(), [
          {
            name: 'memberships:withdrawInvitation',
            args: { membershipId: 'm_rosa' },
          },
        ]);

        yield* convex.release('memberships:withdrawInvitation');
        yield* play.expect(dialog).toBeAbsent();
        assert.deepStrictEqual(yield* toasts, [
          { type: 'success', title: 'Invitación retirada.' },
        ]);
      })
  );

  it.effect(
    'revokes an active Membresía after confirmation, and stays open on a refusal',
    () =>
      Effect.gen(function* () {
        const convex = yield* FakeConvex;
        const play = yield* mount([carlos, luis]);
        const dialog = HtmlLocator.role('dialog', {
          name: 'Revocar Membresía',
        });
        const confirm = inDialog('Revocar Membresía', button('Revocar'));

        yield* play.click(button('Revocar'));
        yield* play
          .expect(
            Locator.text(
              'La Membresía de Carlos se revoca de inmediato y no se puede deshacer. Volver a invitar a la persona crea una Membresía nueva.'
            )
          )
          .toExist();
        convex.answer(
          'memberships:revoke',
          Effect.fail(
            new MembershipsShared.RoleRequiredError({ role: 'administrator' })
          )
        );
        yield* play.click(confirm);
        yield* play.expect(confirm).toBeDisabled(false);
        yield* play.expect(dialog).toExist();

        convex.answer('memberships:revoke', Effect.succeed(null));
        yield* play.click(confirm);
        yield* play.expect(dialog).toBeAbsent();
        assert.deepStrictEqual(
          convex.calls().map(({ name, args }) => ({ name, args })),
          [
            { name: 'memberships:revoke', args: { membershipId: 'm_carlos' } },
            { name: 'memberships:revoke', args: { membershipId: 'm_carlos' } },
          ]
        );
        assert.deepStrictEqual(yield* toasts, [
          {
            type: 'error',
            title:
              'Solo un Administrador de la Unidad residencial puede hacer esto.',
          },
          { type: 'success', title: 'Membresía revocada.' },
        ]);
      })
  );

  it.effect(
    'disables only the selected row during resend and reports success',
    () =>
      Effect.gen(function* () {
        const convex = yield* FakeConvex;
        const play = yield* mount([rosa, carlos]);

        yield* convex.hold('memberships:resendInvitation');
        yield* play.click(button('Reenviar'));
        yield* play.expect(button('Reenviar')).toBeDisabled();
        yield* play.expect(button('Retirar')).toBeDisabled();
        yield* play.expect(button('Revocar')).toBeDisabled(false);
        yield* convex.release('memberships:resendInvitation');
        yield* play.expect(button('Reenviar')).toBeDisabled(false);
        assert.deepStrictEqual(convex.calls(), [
          {
            name: 'memberships:resendInvitation',
            args: { membershipId: 'm_rosa' },
          },
        ]);
        assert.deepStrictEqual(yield* toasts, [
          { type: 'success', title: 'Solicitud de reenvío registrada.' },
        ]);
      })
  );

  it.effect('changes an active Residente’s Tipo de ocupación', () =>
    Effect.gen(function* () {
      const convex = yield* FakeConvex;
      const play = yield* mount([carlos]);

      yield* play.click(
        HtmlLocator.role('combobox', {
          name: 'Tipo de ocupación de Carlos',
        })
      );
      yield* play.click(HtmlLocator.role('option', { name: 'Propietario' }));
      assert.deepStrictEqual(convex.calls(), [
        {
          name: 'memberships:updateOccupancyType',
          args: { membershipId: 'm_carlos', occupancyType: 'owner' },
        },
      ]);
      assert.deepStrictEqual(yield* toasts, [
        { type: 'success', title: 'Tipo de ocupación actualizado.' },
      ]);
    })
  );

  it.effect('discards the invite dialog’s values when it closes', () =>
    Effect.gen(function* () {
      const play = yield* mount([rosa]);
      const convex = yield* FakeConvex;
      const email = HtmlLocator.role('textbox', { name: 'Correo*' });
      const dialog = HtmlLocator.role('dialog', { name: 'Invitar persona' });

      yield* play.click(button('Invitar persona'));
      yield* convex.push('apartments:list', Result.succeed([]));
      yield* play.expect(dialog).toExist();
      yield* play.type(email, 'jorge@example.org');
      yield* play.click(inDialog('Invitar persona', button('Cancelar')));
      yield* play.expect(dialog).toBeAbsent();

      yield* play.click(button('Invitar persona'));
      yield* play.expect(email).toHaveValue('');
    })
  );

  it.effect('says why when the list is refused', () =>
    Effect.gen(function* () {
      yield* TestClock.setTime(NOW);
      const convex = yield* FakeConvex;
      const play = yield* HtmlPlay.make(MembershipsPanelTest, {
        groupingWord: 'torre',
        ownMembershipIds: [],
        mobile: false,
      });
      yield* convex.push(
        'memberships:list',
        Result.fail(
          new MembershipsShared.RoleRequiredError({ role: 'administrator' })
        )
      );

      yield* play
        .expect(
          HtmlLocator.role('alert').pipe(
            Locator.and(
              Locator.text(
                'Solo un Administrador de la Unidad residencial puede hacer esto.'
              )
            )
          )
        )
        .toExist();
    })
  );
});
