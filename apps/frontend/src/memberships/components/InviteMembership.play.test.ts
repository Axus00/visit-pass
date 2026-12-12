import { WebSocketClient } from '@confect/js';
import { assert, layer } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import { Component } from 'effect/ui';
import { HtmlLocator, HtmlPlay } from 'effect/ui/html/testing';
import { Locator, Play, TestHost } from 'effect/ui/testing';

import * as ApartmentsShared from '@repo/backend/shared/apartments';
import * as MembershipsShared from '@repo/backend/shared/memberships';

import { CALL_FAILED_MESSAGE } from '#common/commands/Toasts';
import { FakeConvex, fakeConvexLayer } from '#common/testing/FakeConvex';

import {
  InviteMembershipCall,
  InviteMembershipDialogNoDeps,
} from './InviteMembership.ts';

const apartment = (id: string, grouping: string, number: string) =>
  Result.getOrThrow(
    Schema.decodeUnknownResult(ApartmentsShared.ApartmentsDocSchema)({
      _id: id,
      _creationTime: 0,
      residentialUnitId: 'unit_almendros',
      grouping,
      number,
    })
  );

const apartments = [
  apartment('a_t1_101', '1', '101'),
  apartment('a_t2_101', '2', '101'),
  { ...apartment('a_t3_101', '3', '101'), deactivatedAt: 1 },
];

const InviteMembershipDialogTest = InviteMembershipDialogNoDeps.pipe(
  Component.provide(InviteMembershipCall.layer)
);

const testLayer = fakeConvexLayer.pipe(Layer.provideMerge(TestHost.layer()));

const submit = HtmlLocator.role('button', { name: 'Invitar' });
const cancel = HtmlLocator.role('button', { name: 'Cancelar' });
const email = HtmlLocator.role('textbox', { name: 'Correo*' });
const name = HtmlLocator.role('textbox', { name: 'Nombre*' });
const dialog = HtmlLocator.role('dialog', { name: 'Invitar persona' });

const pick = (
  play: {
    readonly click: (
      locator: Locator.Locator
    ) => Effect.Effect<void, Play.StepError>;
  },
  label: string,
  option: string
) =>
  Effect.gen(function* () {
    yield* play.click(HtmlLocator.role('combobox', { name: label }));
    yield* play.click(HtmlLocator.role('option', { name: option }));
  });

const openDialog = Effect.gen(function* () {
  const play = yield* HtmlPlay.make(InviteMembershipDialogTest, {
    open: true,
    apartments,
    groupingWord: 'torre',
    mobile: false,
  });
  yield* play.expect(dialog).toExist();
  return play;
});

layer(testLayer, { buildPerTest: true })('InviteMembership', (it) => {
  it.effect('refuses an empty form with three messages and no call', () =>
    Effect.gen(function* () {
      const convex = yield* FakeConvex;
      const play = yield* openDialog;

      yield* play.click(submit);
      yield* play.expect(Locator.text('Escribe un correo válido.')).toExist();
      yield* play.expect(Locator.text('Escribe el nombre.')).toExist();
      yield* play.expect(Locator.text('Elige un Apartamento.')).toExist();
      yield* play.expect(email).toHaveAttribute('aria-invalid', 'true');
      yield* play.expect(dialog).toExist();
      assert.deepStrictEqual(convex.calls(), []);
    })
  );

  it.effect(
    'invites a Residente with trimmed values, then closes and says so',
    () =>
      Effect.gen(function* () {
        const convex = yield* FakeConvex;
        const play = yield* openDialog;

        yield* play.type(email, ' martina@example.org ');
        yield* play.type(name, ' Martina López ');
        yield* pick(play, 'Apartamento', 'Torre 2 · Apto 101');
        yield* pick(play, 'Tipo de ocupación', 'Arrendatario');
        yield* play
          .expect(
            Locator.text(
              'Elige el Apartamento del Residente. El Tipo de ocupación no cambia sus permisos.'
            )
          )
          .toExist();
        yield* play.click(submit);

        assert.deepStrictEqual(convex.calls(), [
          {
            name: 'memberships:invite',
            args: {
              name: 'Martina López',
              email: 'martina@example.org',
              role: 'resident',
              apartmentId: 'a_t2_101',
              occupancyType: 'tenant',
            },
          },
        ]);
        assert.deepStrictEqual(play.root.emitted, [{ _tag: 'Closed' }]);
        assert.deepStrictEqual(
          convex.toasts().map(({ type, title }) => ({ type, title })),
          [{ type: 'success', title: 'Invitaste a Martina López.' }]
        );
        // The values are discarded, so the next opening starts empty.
        yield* play.expect(email).toHaveValue('');
        yield* play.expect(name).toHaveValue('');
      })
  );

  it.effect('invites a Portero without an Apartamento', () =>
    Effect.gen(function* () {
      const convex = yield* FakeConvex;
      const play = yield* openDialog;

      yield* play.type(email, 'jorge@example.org');
      yield* play.type(name, 'Jorge Ruiz');
      yield* pick(play, 'Rol', 'Portero');
      yield* play
        .expect(HtmlLocator.role('combobox', { name: 'Apartamento' }))
        .toBeAbsent();
      yield* play
        .expect(
          Locator.text(
            'El Portero pertenece a la Unidad residencial y no necesita un Apartamento.'
          )
        )
        .toExist();
      yield* play.click(submit);

      assert.deepStrictEqual(convex.calls(), [
        {
          name: 'memberships:invite',
          args: {
            name: 'Jorge Ruiz',
            email: 'jorge@example.org',
            role: 'gatekeeper',
          },
        },
      ]);
    })
  );

  it.effect(
    'keeps the dialog and its values on a refusal, and never submits twice',
    () =>
      Effect.gen(function* () {
        const convex = yield* FakeConvex;
        convex.answer(
          'memberships:invite',
          Effect.fail(new MembershipsShared.DuplicateMembershipError())
        );
        yield* convex.hold('memberships:invite');
        const play = yield* openDialog;

        yield* play.type(email, 'jorge@example.org');
        yield* play.type(name, 'Jorge Ruiz');
        yield* pick(play, 'Rol', 'Portero');
        yield* play.click(submit);
        yield* play.expect(submit).toBeDisabled();
        yield* play.expect(cancel).toBeDisabled();
        // Ctrl+Enter submits the form even while its button is disabled.
        yield* play.keydown(Locator.tag('form'), 'Enter', { ctrl: true });
        assert.strictEqual(convex.calls().length, 1);

        yield* convex.release('memberships:invite');
        yield* play.expect(submit).toBeDisabled(false);
        yield* play.expect(dialog).toExist();
        yield* play.expect(email).toHaveValue('jorge@example.org');
        assert.deepStrictEqual(play.root.emitted, []);
        assert.deepStrictEqual(
          convex.toasts().map(({ type, title }) => ({ type, title })),
          [
            {
              type: 'error',
              title:
                'Ese correo ya tiene una Membresía pendiente o activa con ese Rol y Apartamento.',
            },
          ]
        );
      })
  );

  it.effect(
    'keeps the dialog and says to try again when the call fails untyped',
    () =>
      Effect.gen(function* () {
        const convex = yield* FakeConvex;
        convex.answer(
          'memberships:invite',
          Effect.fail(
            new WebSocketClient.WebSocketClientError({
              cause: new Error('connection lost'),
            })
          )
        );
        const play = yield* openDialog;

        yield* play.type(email, 'jorge@example.org');
        yield* play.type(name, 'Jorge Ruiz');
        yield* pick(play, 'Rol', 'Portero');
        yield* play.click(submit);
        yield* play.expect(submit).toBeDisabled(false);
        yield* play.expect(email).toHaveValue('jorge@example.org');
        assert.deepStrictEqual(play.root.emitted, []);
        assert.deepStrictEqual(
          convex.toasts().map(({ type, title }) => ({ type, title })),
          [{ type: 'error', title: CALL_FAILED_MESSAGE }]
        );
      })
  );

  it.effect('offers only active Apartamentos', () =>
    Effect.gen(function* () {
      const play = yield* openDialog;

      yield* play.click(HtmlLocator.role('combobox', { name: 'Apartamento' }));
      yield* play
        .expect(HtmlLocator.role('option', { name: 'Torre 1 · Apto 101' }))
        .toExist();
      yield* play
        .expect(HtmlLocator.role('option', { name: 'Torre 3 · Apto 101' }))
        .toBeAbsent();
    })
  );

  it.effect('reports Closed when Cancelar is pressed, without a call', () =>
    Effect.gen(function* () {
      const convex = yield* FakeConvex;
      const play = yield* openDialog;

      yield* play.type(email, 'jorge@example.org');
      yield* play.click(cancel);
      assert.deepStrictEqual(play.root.emitted, [{ _tag: 'Closed' }]);
      assert.deepStrictEqual(convex.calls(), []);
    })
  );
});
