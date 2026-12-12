import { describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';
import { Html } from 'effect/ui/html';
import { HtmlLocator, HtmlScene } from 'effect/ui/html/testing';
import { Locator } from 'effect/ui/testing';

import {
  Button,
  Field,
  FieldError,
  FieldLabel,
  GlobalSpinner,
  Input,
} from './primitives.ts';

const Form = Html.component({
  name: 'PrimitivesForm',
  props: Schema.Struct({ pending: Schema.Boolean, error: Schema.String }),
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    h.form.children(
      Field(h, { invalid: h.props.error !== '' }).children(
        FieldLabel(h).attr('for', 'label').children('Etiqueta'),
        Input(h).attrs({ id: 'label', name: 'label' }),
        h.props.error === '' ? null : FieldError(h).children(h.props.error)
      ),
      Button(h).children('Cancelar'),
      Button(h, { type: 'submit', pending: h.props.pending }).children(
        'Guardar'
      )
    ),
});

const Spinner = Html.component({
  name: 'PrimitivesSpinner',
  props: Schema.Struct({}),
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    GlobalSpinner(h, { appName: 'Visit Pass', message: 'Cerrando sesión' }),
});

describe('Effect UI primitives', () => {
  it.effect('keeps a plain button from submitting its form', () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(Form, { pending: false, error: '' });
      s.expect(HtmlLocator.role('button', { name: 'Cancelar' }))
        .toHaveAttribute('type', 'button')
        .expect(HtmlLocator.role('button', { name: 'Guardar' }))
        .toHaveAttribute('type', 'submit');
    })
  );

  it.effect('disables a pending button so it cannot submit twice', () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(Form, { pending: true, error: '' });
      s.expect(HtmlLocator.role('button', { name: 'Guardar' })).toHaveAttribute(
        'disabled',
        ''
      );
    })
  );

  it.effect('labels the input and announces a field error', () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(Form, {
        pending: false,
        error: 'Ya existe un apartamento con esta etiqueta',
      });
      s.expect(HtmlLocator.label('Etiqueta'))
        .toExist()
        .expect(HtmlLocator.role('alert'))
        .toHaveText('Ya existe un apartamento con esta etiqueta')
        .expect(Locator.attr('data-invalid', 'true'))
        .toExist();
    })
  );

  it.effect('names the app and the wait on the global spinner', () =>
    Effect.gen(function* () {
      const s = yield* HtmlScene.make(Spinner, {});
      s.expect(Locator.text('Visit Pass'))
        .toExist()
        .expect(Locator.text('Cerrando sesión'))
        .toExist();
    })
  );
});
