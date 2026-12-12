import { WebSocketClient } from '@confect/js';
import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Toaster } from 'effect/ui/kit';

import refs from '@repo/backend/refs';
import * as ResidentialUnitsShared from '@repo/backend/shared/residentialUnits';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Icon,
  icons,
} from '@repo/ui';

import { failureToast, showToast } from '#memberships/commands/Toasts';
import { OptionSelect } from '#memberships/components/OptionSelect';
import { PageHeader } from '#memberships/components/PageParts';
import { formatGroupingWord } from '#memberships/domain/UnitAccess';
import * as Confect from '#session/services/Confect';

/** The option of a unit whose Apartamentos have no Agrupación. */
const NO_GROUPINGS = 'none' as const;

const GROUPING_WORD_OPTIONS = [
  { value: NO_GROUPINGS, label: 'Sin Agrupaciones' },
  ...ResidentialUnitsShared.GROUPING_WORDS.map((groupingWord) => ({
    value: groupingWord,
    label: formatGroupingWord(groupingWord),
  })),
];

const isGroupingOption = Schema.is(
  Schema.Literals([NO_GROUPINGS, ...ResidentialUnitsShared.GROUPING_WORDS])
);

export const UnitSettingsPanelMessage = UiSchema.TaggedEnum({
  PickedGroupingWord: { value: Schema.String },
  SettledGroupingWord: {},
});

/** Saves the unit's word for its Agrupaciones and toasts the outcome. */
export class UpdateGroupingWord extends Command.Service<UpdateGroupingWord>()(
  'apartments/UpdateGroupingWord',
  {
    args: ResidentialUnitsShared.UpdateGroupingWordDto.fields,
    success: UnitSettingsPanelMessage,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* WebSocketClient.WebSocketClient;
      const toaster = yield* Toaster;
      return (change) =>
        Confect.mutation(
          refs.public.residentialUnits.updateGroupingWord,
          change
        ).pipe(
          Effect.match({
            onFailure: failureToast,
            onSuccess: () => ({
              type: 'success' as const,
              title: 'Agrupación actualizada.',
            }),
          }),
          Effect.flatMap((toast) => showToast(toaster, toast)),
          Effect.as(UnitSettingsPanelMessage.SettledGroupingWord()),
          Effect.uninterruptible,
          Effect.provideService(WebSocketClient.WebSocketClient, client)
        );
    })
  );
}

/**
 * The Ajustes section, the React `UnitSettingsPanel`: the unit's word for
 * its Agrupaciones. Choosing an option saves it at once, even the current
 * one, as React's select did; the select is disabled while it saves. The
 * select shows `groupingWord`, so it follows the unit once Convex pushes the
 * change.
 */
export const UnitSettingsPanelNoDeps = Html.component({
  name: 'UnitSettingsPanel',
  props: Schema.Struct({
    groupingWord: ResidentialUnitsShared.GroupingWord,
  }),
  model: Schema.Struct({ busy: Schema.Boolean }),
  message: UnitSettingsPanelMessage,
}).make({
  init: () => ({ busy: false }),
  update: {
    PickedGroupingWord: ($, { value }) => {
      if ($.model.busy || !isGroupingOption(value)) return $.model;

      const groupingWord = value === NO_GROUPINGS ? null : value;
      return $.evolve({ busy: true }).run(
        UpdateGroupingWord.make({ groupingWord })
      );
    },
    SettledGroupingWord: ($) => $.evolve({ busy: false }),
  },
  view: (h, model) =>
    h.div.class('contents').children(
      PageHeader(h, {
        eyebrow: 'Unidad residencial',
        title: 'Ajustes',
        description: [
          'Define cómo se identifican los Apartamentos de la unidad.',
        ],
      }),
      Card(h, { class: 'max-w-2xl' })
        .attr('data-size', 'default')
        .children(
          CardHeader(h).children(
            CardTitle(h, { class: 'flex items-center gap-2 text-lg' }).children(
              Icon(h, icons.Building2, { class: 'size-5 text-primary' }),
              'Agrupaciones'
            ),
            CardDescription(h).children(
              'Elige cómo se llama cada grupo de Apartamentos. Si cada número es único en la unidad, puedes elegir «Sin Agrupaciones».'
            )
          ),
          CardContent(h, { class: 'flex flex-col gap-2' }).children(
            OptionSelect(h, {
              key: 'grouping-word',
              props: {
                label: 'Agrupación de la Unidad residencial',
                value: h.props.groupingWord ?? NO_GROUPINGS,
                options: GROUPING_WORD_OPTIONS,
                disabled: model.busy,
              },
              onEmit: {
                Picked: ({ value }) =>
                  UnitSettingsPanelMessage.PickedGroupingWord({ value }),
              },
            }),
            h.p
              .class('text-xs text-muted-foreground')
              .children(
                'El cambio se guarda al elegir una opción. Los Apartamentos conservan su número y su grupo actual.'
              )
          )
        )
    ),
});

/** The Ajustes section with its Command. */
export const UnitSettingsPanel = UnitSettingsPanelNoDeps.pipe(
  Component.provide(UpdateGroupingWord.layer)
);
