import { assert, layer } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import { Component } from 'effect/ui';
import { HtmlLocator, HtmlPlay } from 'effect/ui/html/testing';
import { Locator, TestHost } from 'effect/ui/testing';

import * as ApartmentsShared from '@repo/backend/shared/apartments';
import * as MembershipsShared from '@repo/backend/shared/memberships';
import type * as ResidentialUnitsShared from '@repo/backend/shared/residentialUnits';

import { ApartmentList } from '#apartments/queries/ApartmentList';
import { FakeConvex, fakeConvexLayer } from '#common/testing/FakeConvex';
import { MembershipList } from '#memberships/queries/MembershipList';

import { SaveApartment } from './ApartmentFormDialog.ts';
import { ApartmentsPanelNoDeps, RemoveApartment } from './ApartmentsPanel.ts';

const apartment = (
  id: string,
  grouping: string | null,
  number: string,
  fields: Record<string, unknown> = {}
) =>
  Result.getOrThrow(
    Schema.decodeUnknownResult(ApartmentsShared.ApartmentsDocSchema)({
      _id: id,
      _creationTime: 0,
      residentialUnitId: 'unit_almendros',
      grouping,
      number,
      ...fields,
    })
  );

const membership = (
  id: string,
  status: MembershipsShared.MembershipSummary['status'],
  label: { readonly grouping: string | null; readonly number: string }
) =>
  Result.getOrThrow(
    Schema.decodeUnknownResult(MembershipsShared.MembershipSummary)({
      _id: id,
      name: id,
      email: `${id}@example.org`,
      role: 'resident',
      status,
      occupancyType: 'owner',
      apartment: label,
      invitedAt: 0,
      invitationExpiresAt: 1,
      invitationDelivery: 'sent',
    })
  );

const north = apartment('a_north', 'Norte', '101');
const south = apartment('a_south', 'Sur', '101');
const old = apartment('a_old', null, '302', { deactivatedAt: 1 });

// The React test's unit: equal numbers in two groups, one active Residente.
const twoGroups = {
  apartments: [north, south, old],
  memberships: [
    membership('m_active', 'active', { grouping: 'Norte', number: '101' }),
    membership('m_pending', 'pending', { grouping: 'Norte', number: '101' }),
    membership('m_revoked', 'revoked', { grouping: 'Sur', number: '101' }),
  ],
};

const ApartmentsPanelTest = ApartmentsPanelNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      RemoveApartment.layer,
      SaveApartment.layer,
      ApartmentList.layer,
      MembershipList.layer
    )
  )
);

const testLayer = fakeConvexLayer.pipe(Layer.provideMerge(TestHost.layer()));

const mount = (
  groupingWord: ResidentialUnitsShared.GroupingWord,
  data: {
    readonly apartments: ReadonlyArray<
      typeof ApartmentsShared.ApartmentsDocSchema.Type
    >;
    readonly memberships: ReadonlyArray<MembershipsShared.MembershipSummary>;
  }
) =>
  Effect.gen(function* () {
    const convex = yield* FakeConvex;
    const play = yield* HtmlPlay.make(ApartmentsPanelTest, {
      groupingWord,
      mobile: false,
    });
    yield* convex.push('apartments:list', Result.succeed(data.apartments));
    yield* convex.push('memberships:list', Result.succeed(data.memberships));
    return play;
  });

const toasts = Effect.gen(function* () {
  const convex = yield* FakeConvex;
  return convex.toasts().map(({ type, title }) => ({ type, title }));
});

const button = (name: string | RegExp) => HtmlLocator.role('button', { name });
const dialog = (name: string) => HtmlLocator.role('dialog', { name });
const inDialog = (name: string, locator: Locator.Locator) =>
  Locator.inside(dialog(name), locator);
const numberField = (name: string) =>
  inDialog(name, HtmlLocator.role('textbox', { name: 'Número*' }));

layer(testLayer, { buildPerTest: true })('ApartmentsPanel', (it) => {
  it.effect(
    'keeps equal numbers in different groups separate and only counts active residents',
    () =>
      Effect.gen(function* () {
        const play = yield* mount('torre', twoGroups);

        yield* play
          .expect(button('Torre Norte · Apto 101, 1 Residente activo'))
          .toExist();
        yield* play
          .expect(button('Torre Sur · Apto 101, 0 Residentes activos'))
          .toExist();
        yield* play.expect(Locator.text('Desactivado')).toExist();
        yield* play.expect(button(/302/)).toBeAbsent();
        yield* play
          .expect(
            Locator.text('2 Torres · 3 Apartamentos · 1 Residente activo')
          )
          .toExist();
        yield* play
          .expect(HtmlLocator.role('list', { name: 'Sin Agrupación' }))
          .toExist();
      })
  );

  it.effect(
    'uses the selected group when creating an apartment from its card',
    () =>
      Effect.gen(function* () {
        const convex = yield* FakeConvex;
        const play = yield* mount('bloque', twoGroups);

        yield* play.click(button('Agregar a Bloque Sur'));
        yield* play
          .expect(
            inDialog(
              'Agregar Apartamento',
              HtmlLocator.role('textbox', { name: 'Bloque*' })
            )
          )
          .toHaveValue('Sur');
        yield* play.type(numberField('Agregar Apartamento'), '203');
        yield* play.click(inDialog('Agregar Apartamento', button('Agregar')));

        assert.deepStrictEqual(convex.calls(), [
          {
            name: 'apartments:create',
            args: { grouping: 'Sur', number: '203' },
          },
        ]);
        yield* play.expect(dialog('Agregar Apartamento')).toBeAbsent();
        assert.deepStrictEqual(yield* toasts, [
          { type: 'success', title: 'Apartamento creado.' },
        ]);
      })
  );

  it.effect('an empty number never reaches the backend', () =>
    Effect.gen(function* () {
      const convex = yield* FakeConvex;
      const play = yield* mount('torre', twoGroups);

      yield* play.click(button('Agregar Apartamento'));
      yield* play.click(inDialog('Agregar Apartamento', button('Agregar')));
      yield* play.expect(Locator.text('Escribe la Torre.')).toExist();
      yield* play
        .expect(Locator.text('Escribe el número del Apartamento.'))
        .toExist();
      yield* play
        .expect(numberField('Agregar Apartamento'))
        .toHaveAttribute('aria-invalid', 'true');

      yield* play.type(
        inDialog(
          'Agregar Apartamento',
          HtmlLocator.role('textbox', { name: 'Torre*' })
        ),
        ' 3 '
      );
      yield* play.type(numberField('Agregar Apartamento'), '   ');
      yield* play.click(inDialog('Agregar Apartamento', button('Agregar')));
      yield* play
        .expect(Locator.text('Escribe el número del Apartamento.'))
        .toExist();
      assert.deepStrictEqual(convex.calls(), []);

      yield* play.type(numberField('Agregar Apartamento'), ' 301 ');
      yield* play.click(inDialog('Agregar Apartamento', button('Agregar')));
      assert.deepStrictEqual(convex.calls(), [
        { name: 'apartments:create', args: { grouping: '3', number: '301' } },
      ]);
    })
  );

  it.effect(
    'waits for the backend, and keeps the values on a typed refusal',
    () =>
      Effect.gen(function* () {
        const convex = yield* FakeConvex;
        const play = yield* mount('torre', twoGroups);
        const submit = inDialog('Agregar Apartamento', button('Agregar'));
        const cancel = inDialog('Agregar Apartamento', button('Cancelar'));

        yield* play.click(button('Agregar a Torre Norte'));
        yield* play.type(numberField('Agregar Apartamento'), '101');
        yield* convex.hold('apartments:create');
        convex.answer(
          'apartments:create',
          Effect.fail(new ApartmentsShared.DuplicateApartmentError())
        );
        yield* play.click(submit);
        yield* play.expect(submit).toBeDisabled();
        yield* play.expect(cancel).toBeDisabled();
        yield* play.keydown(Locator.tag('form'), 'Enter', { ctrl: true });
        assert.strictEqual(convex.calls().length, 1);

        yield* convex.release('apartments:create');
        yield* play.expect(submit).toBeDisabled(false);
        yield* play.expect(dialog('Agregar Apartamento')).toExist();
        yield* play
          .expect(numberField('Agregar Apartamento'))
          .toHaveValue('101');
        assert.deepStrictEqual(yield* toasts, [
          {
            type: 'error',
            title: 'Ya existe un Apartamento con esa Agrupación y ese número.',
          },
        ]);
      })
  );

  it.effect('renames an Apartamento from its tile menu', () =>
    Effect.gen(function* () {
      const convex = yield* FakeConvex;
      const play = yield* mount('torre', twoGroups);

      yield* play.click(button('Torre Norte · Apto 101, 1 Residente activo'));
      yield* play.click(HtmlLocator.role('menuitem', { name: 'Editar' }));
      yield* play.expect(numberField('Editar Apartamento')).toHaveValue('101');
      yield* play
        .expect(
          inDialog(
            'Editar Apartamento',
            HtmlLocator.role('textbox', { name: 'Torre*' })
          )
        )
        .toHaveValue('Norte');
      yield* play.type(numberField('Editar Apartamento'), '101A');
      yield* play.click(
        inDialog('Editar Apartamento', button('Guardar cambios'))
      );

      assert.deepStrictEqual(convex.calls(), [
        {
          name: 'apartments:rename',
          args: { apartmentId: 'a_north', grouping: 'Norte', number: '101A' },
        },
      ]);
      yield* play.expect(dialog('Editar Apartamento')).toBeAbsent();
      assert.deepStrictEqual(yield* toasts, [
        { type: 'success', title: 'Apartamento actualizado.' },
      ]);

      yield* convex.push(
        'apartments:list',
        Result.succeed([{ ...north, number: '101A' }, south, old])
      );
      yield* play.click(
        button('Torre Norte · Apto 101A, 0 Residentes activos')
      );
      yield* play.click(HtmlLocator.role('menuitem', { name: 'Editar' }));
      yield* play.expect(numberField('Editar Apartamento')).toHaveValue('101A');
    })
  );

  it.effect(
    'removes after confirmation, once, with the tiles disabled meanwhile',
    () =>
      Effect.gen(function* () {
        const convex = yield* FakeConvex;
        const play = yield* mount('torre', twoGroups);
        const tile = button('Torre Sur · Apto 101, 0 Residentes activos');
        const confirm = inDialog('Eliminar Apartamento', button('Eliminar'));

        yield* play.click(tile);
        yield* play.click(HtmlLocator.role('menuitem', { name: 'Eliminar' }));
        yield* play
          .expect(
            Locator.text(
              'Vas a eliminar Torre Sur · Apto 101. Si ya tuvo Membresías, se desactivará y no podrás elegirlo al invitar.'
            )
          )
          .toExist();
        yield* play.click(inDialog('Eliminar Apartamento', button('Cancelar')));
        yield* play.expect(dialog('Eliminar Apartamento')).toBeAbsent();
        assert.deepStrictEqual(convex.calls(), []);

        yield* play.click(tile);
        yield* play.click(HtmlLocator.role('menuitem', { name: 'Eliminar' }));
        yield* convex.hold('apartments:remove');
        convex.answer('apartments:remove', Effect.succeed('deactivated'));
        yield* play.click(confirm);
        yield* play.expect(confirm).toBeDisabled();
        yield* play.expect(tile).toBeDisabled();
        yield* play.keydown(Locator.tag('form'), 'Enter', { ctrl: true });
        assert.deepStrictEqual(convex.calls(), [
          { name: 'apartments:remove', args: { apartmentId: 'a_south' } },
        ]);

        yield* convex.release('apartments:remove');
        yield* play.expect(dialog('Eliminar Apartamento')).toBeAbsent();
        yield* play.expect(tile).toBeDisabled(false);
        assert.deepStrictEqual(yield* toasts, [
          {
            type: 'success',
            title:
              'El Apartamento ya tuvo Membresías, así que se desactivó en lugar de eliminarse.',
          },
        ]);
      })
  );

  it.effect('closes the removal dialog on a refusal and says why', () =>
    Effect.gen(function* () {
      const convex = yield* FakeConvex;
      const play = yield* mount('torre', twoGroups);

      yield* play.click(button('Torre Norte · Apto 101, 1 Residente activo'));
      yield* play.click(HtmlLocator.role('menuitem', { name: 'Eliminar' }));
      convex.answer(
        'apartments:remove',
        Effect.fail(new ApartmentsShared.ApartmentInUseError())
      );
      yield* play.click(inDialog('Eliminar Apartamento', button('Eliminar')));
      yield* play.expect(dialog('Eliminar Apartamento')).toBeAbsent();
      assert.deepStrictEqual(yield* toasts, [
        {
          type: 'error',
          title:
            'El Apartamento tiene Membresías pendientes o activas. Revócalas o retíralas antes de eliminarlo.',
        },
      ]);
    })
  );

  it.effect('a unit without Agrupaciones asks only for the number', () =>
    Effect.gen(function* () {
      const convex = yield* FakeConvex;
      const play = yield* mount(null, {
        apartments: [apartment('a_1', null, '1'), apartment('a_2', null, '2')],
        memberships: [],
      });

      yield* play
        .expect(HtmlLocator.role('list', { name: 'Apartamentos' }))
        .toExist();
      yield* play.expect(button(/^Agregar a/)).toBeAbsent();
      yield* play
        .expect(Locator.text('Agrupaciones', { exact: false }))
        .toBeAbsent();

      yield* play.click(button('Agregar Apartamento'));
      yield* play
        .expect(Locator.text('Un Apartamento se identifica por su número.'))
        .toExist();
      yield* play
        .expect(HtmlLocator.role('textbox', { name: /Torre/ }))
        .toBeAbsent();
      yield* play.type(numberField('Agregar Apartamento'), '3');
      yield* play.click(inDialog('Agregar Apartamento', button('Agregar')));
      assert.deepStrictEqual(convex.calls(), [
        { name: 'apartments:create', args: { grouping: null, number: '3' } },
      ]);
    })
  );

  it.effect('offers the first Apartamento when there is none', () =>
    Effect.gen(function* () {
      const play = yield* mount('torre', { apartments: [], memberships: [] });

      yield* play.expect(Locator.text('Aún no hay Apartamentos')).toExist();
      yield* play.click(button('Agregar Apartamento'));
      yield* play.expect(dialog('Agregar Apartamento')).toExist();
    })
  );

  it.effect('shows a typed failure inline instead of the list', () =>
    Effect.gen(function* () {
      const convex = yield* FakeConvex;
      const play = yield* HtmlPlay.make(ApartmentsPanelTest, {
        groupingWord: 'torre',
        mobile: false,
      });

      yield* play.expect(HtmlLocator.role('alert')).toBeAbsent();
      yield* convex.push('apartments:list', Result.succeed([north]));
      yield* convex.push(
        'memberships:list',
        Result.fail(
          new MembershipsShared.RoleRequiredError({ role: 'administrator' })
        )
      );
      yield* play
        .expect(HtmlLocator.role('alert'))
        .toHaveText(
          'Solo un Administrador de la Unidad residencial puede hacer esto.'
        );
      yield* play.expect(button(/Agregar/)).toBeAbsent();
    })
  );
});
