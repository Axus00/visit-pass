import { assert, layer } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import { Component } from 'effect/ui';
import { HtmlLocator, HtmlPlay } from 'effect/ui/html/testing';
import { Locator, Play, TestHost } from 'effect/ui/testing';

import * as MembershipsShared from '@repo/backend/shared/memberships';

import { FakeConvex, fakeConvexLayer } from '#memberships/testing/FakeConvex';

import {
  UnitSettingsPanelNoDeps,
  UpdateGroupingWord,
} from './UnitSettingsPanel.ts';

const UnitSettingsPanelTest = UnitSettingsPanelNoDeps.pipe(
  Component.provide(UpdateGroupingWord.layer)
);

const testLayer = fakeConvexLayer.pipe(Layer.provideMerge(TestHost.layer()));

const select = HtmlLocator.role('combobox', {
  name: 'Agrupación de la Unidad residencial',
});

const choose = (
  play: {
    readonly click: (
      locator: Locator.Locator
    ) => Effect.Effect<void, Play.StepError>;
  },
  option: string
) =>
  Effect.gen(function* () {
    yield* play.click(select);
    yield* play.click(HtmlLocator.role('option', { name: option }));
  });

const toasts = Effect.gen(function* () {
  const convex = yield* FakeConvex;
  return convex.toasts().map(({ type, title }) => ({ type, title }));
});

layer(testLayer, { buildPerTest: true })('UnitSettingsPanel', (it) => {
  it.effect('saves the chosen Agrupación at once and says so', () =>
    Effect.gen(function* () {
      const convex = yield* FakeConvex;
      const play = yield* HtmlPlay.make(UnitSettingsPanelTest, {
        groupingWord: 'torre',
      });

      yield* play.expect(select).toHaveText('Torre');
      yield* convex.hold('residentialUnits:updateGroupingWord');
      yield* choose(play, 'Bloque');
      yield* play.expect(select).toBeDisabled();
      assert.deepStrictEqual(convex.calls(), [
        {
          name: 'residentialUnits:updateGroupingWord',
          args: { groupingWord: 'bloque' },
        },
      ]);

      yield* convex.release('residentialUnits:updateGroupingWord');
      yield* play.expect(select).toBeDisabled(false);
      assert.deepStrictEqual(yield* toasts, [
        { type: 'success', title: 'Agrupación actualizada.' },
      ]);
    })
  );

  it.effect(
    '"Sin Agrupaciones" saves no word, and the select follows the unit',
    () =>
      Effect.gen(function* () {
        const convex = yield* FakeConvex;
        const play = yield* HtmlPlay.make(UnitSettingsPanelTest, {
          groupingWord: 'interior',
        });

        yield* choose(play, 'Sin Agrupaciones');
        assert.deepStrictEqual(convex.calls(), [
          {
            name: 'residentialUnits:updateGroupingWord',
            args: { groupingWord: null },
          },
        ]);
        // The select shows the unit's word until Convex pushes the change.
        yield* play.expect(select).toHaveText('Interior');
        play.root.setProps({ groupingWord: null });
        yield* play.expect(select).toHaveText('Sin Agrupaciones');
      })
  );

  it.effect('a refusal toasts its reason', () =>
    Effect.gen(function* () {
      const convex = yield* FakeConvex;
      const play = yield* HtmlPlay.make(UnitSettingsPanelTest, {
        groupingWord: null,
      });

      convex.answer(
        'residentialUnits:updateGroupingWord',
        Effect.fail(
          new MembershipsShared.RoleRequiredError({ role: 'administrator' })
        )
      );
      yield* choose(play, 'Manzana');
      yield* play.expect(select).toBeDisabled(false);
      yield* play.expect(Locator.text('Ajustes')).toExist();
      assert.deepStrictEqual(yield* toasts, [
        {
          type: 'error',
          title:
            'Solo un Administrador de la Unidad residencial puede hacer esto.',
        },
      ]);
    })
  );
});
