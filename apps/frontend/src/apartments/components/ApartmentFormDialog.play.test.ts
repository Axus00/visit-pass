import { assert, layer } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import { HtmlLocator, HtmlPlay } from 'effect/ui/html/testing';
import { Locator, TestHost } from 'effect/ui/testing';

import { FakeConvex, fakeConvexLayer } from '#common/testing/FakeConvex';

import { ApartmentFormDialog } from './ApartmentFormDialog.ts';

const testLayer = fakeConvexLayer.pipe(Layer.provideMerge(TestHost.layer()));

const dialog = HtmlLocator.role('dialog', { name: 'Agregar Apartamento' });
const inDialog = (locator: Locator.Locator) => Locator.inside(dialog, locator);
const torre = inDialog(HtmlLocator.role('textbox', { name: 'Torre*' }));
const number = inDialog(HtmlLocator.role('textbox', { name: 'Número*' }));

layer(testLayer, { buildPerTest: true })('ApartmentFormDialog', (it) => {
  it.effect(
    'opens empty, asks for both fields, and reports Closed on Cancelar',
    () =>
      Effect.gen(function* () {
        const convex = yield* FakeConvex;
        const play = yield* HtmlPlay.make(ApartmentFormDialog, {
          open: true,
          groupingWord: 'torre',
          mobile: false,
        });

        yield* play
          .expect(
            Locator.text(
              'Un Apartamento se identifica por su Agrupación y su número.'
            )
          )
          .toExist();
        yield* play.expect(torre).toHaveValue('');
        yield* play.expect(number).toHaveValue('');
        yield* play.click(
          inDialog(HtmlLocator.role('button', { name: 'Agregar' }))
        );
        yield* play.expect(Locator.text('Escribe la Torre.')).toExist();
        yield* play
          .expect(Locator.text('Escribe el número del Apartamento.'))
          .toExist();
        assert.deepStrictEqual(convex.calls(), []);

        yield* play.click(
          inDialog(HtmlLocator.role('button', { name: 'Cancelar' }))
        );
        assert.deepStrictEqual(play.root.emitted, [{ _tag: 'Closed' }]);
      })
  );

  it.effect('creates the Apartamento and reports Closed', () =>
    Effect.gen(function* () {
      const convex = yield* FakeConvex;
      const play = yield* HtmlPlay.make(ApartmentFormDialog, {
        open: true,
        groupingWord: 'manzana',
        mobile: false,
      });

      yield* play.type(
        inDialog(HtmlLocator.role('textbox', { name: 'Manzana*' })),
        'B'
      );
      yield* play.type(number, '12');
      yield* play.click(
        inDialog(HtmlLocator.role('button', { name: 'Agregar' }))
      );
      assert.deepStrictEqual(convex.calls(), [
        { name: 'apartments:create', args: { grouping: 'B', number: '12' } },
      ]);
      assert.deepStrictEqual(play.root.emitted, [{ _tag: 'Closed' }]);
    })
  );

  it.effect('draws a bottom sheet on mobile', () =>
    Effect.gen(function* () {
      const play = yield* HtmlPlay.make(ApartmentFormDialog, {
        open: true,
        groupingWord: 'torre',
        mobile: true,
      });

      yield* play.expect(dialog).toHaveAttribute('data-side', 'bottom');
      yield* play.expect(dialog).toHaveAttribute('data-slot', 'sheet-content');
      yield* play
        .expect(inDialog(Locator.attr('data-slot', 'sheet-footer')))
        .toExist();
    })
  );
});
