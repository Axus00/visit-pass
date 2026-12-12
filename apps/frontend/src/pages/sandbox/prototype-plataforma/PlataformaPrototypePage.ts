/*
 * PROTOTYPE, throwaway (#47): three variants of `/plataforma`, the
 * Superadmin's screen, on `/sandbox/prototype-plataforma?variant=A|B|C`.
 * Data lives in memory. The floating bar cycles the variants (also ← and →),
 * reseeds the scenario (vacía, en preparación, operando, invitación vencida)
 * and switches to the entry and member screens. `unidad=<slug>` opens a unit,
 * `unidad=lista` the list.
 */
import { AppRoute } from '#routes';
import { Schema } from 'effect';
import { Command, Component, Router, UiSchema } from 'effect/ui';
import { Html, HtmlSubscription } from 'effect/ui/html';

import { PrototypeSwitcher } from '#common/components/PrototypeSwitcher';

import { Stage } from './Stage.ts';
import { SCENARIOS, SCREENS, VARIANTS } from './model.ts';

const PrototypeRoute = AppRoute.subset(['SandboxPrototypePlataforma']);

const PageMessage = UiSchema.TaggedEnum({
  PressedPrevious: {},
  PressedNext: {},
  PickedScenario: { key: Schema.String },
  PickedScreen: { key: Schema.String },
});

const cycle = (current: string, step: 1 | -1) => {
  const index = VARIANTS.findIndex(({ key }) => key === current);
  return VARIANTS[(index + step + VARIANTS.length) % VARIANTS.length]!.key;
};

export const PlataformaPrototypePage = Html.component({
  name: 'PlataformaPrototypePage',
  props: Schema.Struct({ route: PrototypeRoute, mobile: Schema.Boolean }),
  model: Schema.Null,
  message: PageMessage,
})
  .make({
    init: () => null,
    update: {
      PressedPrevious: ($) =>
        $.run(
          Router.patchSearch(AppRoute, $.props.route, {
            variant: cycle($.props.route.search.variant, -1),
          }).pipe(Command.asNoop)
        ),
      PressedNext: ($) =>
        $.run(
          Router.patchSearch(AppRoute, $.props.route, {
            variant: cycle($.props.route.search.variant, 1),
          }).pipe(Command.asNoop)
        ),
      PickedScenario: ($, { key }) => {
        const scenario = SCENARIOS.find((item) => item.key === key)?.key;
        return scenario === undefined
          ? $.model
          : $.run(
              Router.patchSearch(AppRoute, $.props.route, {
                escenario: scenario,
                pantalla: 'plataforma',
                unidad: undefined,
              }).pipe(Command.asNoop)
            );
      },
      PickedScreen: ($, { key }) => {
        const screen = SCREENS.find((item) => item.key === key)?.key;
        return screen === undefined
          ? $.model
          : $.run(
              Router.patchSearch(AppRoute, $.props.route, {
                pantalla: screen,
              }).pipe(Command.asNoop)
            );
      },
    },
    subscriptions: () => [
      HtmlSubscription.keySequences([
        { key: 'ArrowLeft', message: PageMessage.PressedPrevious() },
        { key: 'ArrowRight', message: PageMessage.PressedNext() },
      ]),
    ],
    view: (h) => {
      const { variant, escenario, pantalla, unidad } = h.props.route.search;
      const current = VARIANTS.find(({ key }) => key === variant)!;
      return h.div.class('contents').children(
        Stage(h, {
          key: [variant, escenario, pantalla, unidad ?? ''].join('|'),
          props: {
            variant,
            scenario: escenario,
            screen: pantalla,
            mobile: h.props.mobile,
            ...(unidad === undefined ? {} : { unit: unidad }),
          },
        }),
        PrototypeSwitcher(h, {
          label: `${current.key} · ${current.name}`,
          onPrevious: PageMessage.PressedPrevious(),
          onNext: PageMessage.PressedNext(),
          rows: [
            {
              name: 'Escenario',
              current: escenario,
              choices: SCENARIOS.map(({ key, label }) => ({ key, label })),
              onPick: (key) => PageMessage.PickedScenario({ key }),
            },
            {
              name: 'Pantalla',
              current: pantalla,
              choices: SCREENS.map(({ key, label }) => ({ key, label })),
              onPick: (key) => PageMessage.PickedScreen({ key }),
            },
          ],
        })
      );
    },
  })
  .pipe(Component.provide(Router.PatchSearch.layer));
