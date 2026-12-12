import { assert, layer } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import { Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { HtmlLocator, HtmlPlay } from 'effect/ui/html/testing';
import { Locator, TestHost } from 'effect/ui/testing';

import { FakeConvex, fakeConvexLayer } from '#memberships/testing/FakeConvex';
import {
  ApartmentFormDialogFeature,
  ApartmentsPanelFeature,
  UnitSettingsPanelFeature,
} from '#shell/workspace/WorkspaceFeatures';

import { ApartmentsFeaturesLive } from './index.ts';

const WorkspaceStandInMessage = UiSchema.TaggedEnum({
  ClickedAddApartment: {},
  ClosedDialog: {},
});

/** What the workspace and Inicio do with the slice: render it by contract. */
const WorkspaceStandIn = Html.component({
  name: 'WorkspaceStandIn',
  model: Schema.Struct({ dialog: Schema.Boolean, closed: Schema.Finite }),
  message: WorkspaceStandInMessage,
})
  .make({
    init: () => ({ dialog: false, closed: 0 }),
    update: {
      ClickedAddApartment: ($) => $.evolve({ dialog: true }),
      ClosedDialog: ($) =>
        $.evolve({ dialog: false, closed: $.model.closed + 1 }),
    },
    view: (h, model) =>
      h.div.children(
        h.button
          .attr('type', 'button')
          .on('click', WorkspaceStandInMessage.ClickedAddApartment())
          .children('Inicio: Agregar Apartamento'),
        ApartmentsPanelFeature.render(h, {
          key: 'apartments',
          props: { groupingWord: 'torre', mobile: false },
          fallback: () => h.text(''),
        }),
        UnitSettingsPanelFeature.render(h, {
          key: 'settings',
          props: { groupingWord: 'torre' },
          fallback: () => h.text(''),
        }),
        model.dialog
          ? ApartmentFormDialogFeature.render(h, {
              key: 'apartment',
              props: { groupingWord: 'torre', mobile: false },
              onEmit: { Closed: () => WorkspaceStandInMessage.ClosedDialog() },
              fallback: () => h.text(''),
            })
          : null
      ),
  })
  .pipe(Component.provide(ApartmentsFeaturesLive));

const testLayer = fakeConvexLayer.pipe(Layer.provideMerge(TestHost.layer()));

layer(testLayer, { buildPerTest: true })('ApartmentsFeaturesLive', (it) => {
  it.effect(
    'binds the sections and Inicio’s dialog to the workspace contracts',
    () =>
      Effect.gen(function* () {
        const convex = yield* FakeConvex;
        const play = yield* HtmlPlay.make(WorkspaceStandIn, {});
        yield* convex.push('apartments:list', Result.succeed([]));
        yield* convex.push('memberships:list', Result.succeed([]));

        yield* play
          .expect(HtmlLocator.role('heading', { name: 'Apartamentos' }))
          .toExist();
        yield* play
          .expect(HtmlLocator.role('heading', { name: 'Ajustes' }))
          .toExist();
        yield* play.expect(Locator.text('Aún no hay Apartamentos')).toExist();

        yield* play.click(
          HtmlLocator.role('button', { name: 'Inicio: Agregar Apartamento' })
        );
        const dialog = HtmlLocator.role('dialog', {
          name: 'Agregar Apartamento',
        });
        yield* play
          .expect(
            Locator.inside(
              dialog,
              HtmlLocator.role('textbox', { name: 'Torre*' })
            )
          )
          .toHaveValue('');
        yield* play.click(
          Locator.inside(
            dialog,
            HtmlLocator.role('button', { name: 'Cancelar' })
          )
        );
        yield* play.expect(dialog).toBeAbsent();
        assert.strictEqual(play.root.model()?.closed, 1);
      })
  );
});
