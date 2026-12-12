import { Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';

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
  tw,
} from '@repo/ui';

import { toastedMutation } from '#common/commands/Toasts';
import { OptionSelect } from '#common/components/OptionSelect';
import { PageHeader } from '#common/components/PageParts';
import { formatGroupingWord } from '#domain/UnitAccess';
import * as Confect from '#session/services/Confect';

const NO_GROUPINGS = 'none' as const;

const GROUPING_WORD_OPTIONS = [
  { value: NO_GROUPINGS, label: 'Sin Agrupaciones' },
  ...ResidentialUnitsShared.GROUPING_WORDS.map((value) => ({
    value,
    label: formatGroupingWord(value),
  })),
];

const isGroupingOption = Schema.is(
  Schema.Literals([NO_GROUPINGS, ...ResidentialUnitsShared.GROUPING_WORDS])
);

export const UnitSettingsPanelMessage = UiSchema.TaggedEnum({
  PickedGroupingWord: { groupingWord: ResidentialUnitsShared.GroupingWord },
});

/** Saves the unit's word for its Agrupaciones and toasts the outcome. */
export class UpdateGroupingWord extends Command.Service<UpdateGroupingWord>()(
  'apartments/UpdateGroupingWord',
  {
    args: ResidentialUnitsShared.UpdateGroupingWordDto.fields,
  }
) {
  static readonly layer = this.toLayer(
    toastedMutation(
      (change) =>
        Confect.mutation(
          refs.public.residentialUnits.updateGroupingWord,
          change
        ),
      'Agrupación actualizada.'
    )
  );
}

/** The Ajustes section: choosing an Agrupación word saves it at once. */
export const UnitSettingsPanelNoDeps = Html.component({
  name: 'UnitSettingsPanel',
  props: Schema.Struct({ groupingWord: ResidentialUnitsShared.GroupingWord }),
  model: Schema.Null,
  message: UnitSettingsPanelMessage,
}).make({
  init: () => null,
  update: {
    PickedGroupingWord: ($, { groupingWord }) =>
      $.run(UpdateGroupingWord.make({ groupingWord })),
  },
  view: (h) =>
    h
      .div(
        PageHeader(h, {
          eyebrow: 'Unidad residencial',
          title: 'Ajustes',
          description: [
            'Define cómo se identifican los Apartamentos de la unidad.',
          ],
        }),
        Card(h, { class: tw`max-w-2xl` })
          .attr('data-size', 'default')
          .children(
            CardHeader(h).children(
              CardTitle(h, {
                class: tw`flex items-center gap-2 text-lg`,
              }).children(
                Icon(h, icons.Building2, { class: tw`size-5 text-primary` }),
                'Agrupaciones'
              ),
              CardDescription(h).children(
                'Elige cómo se llama cada grupo de Apartamentos. Si cada número es único en la unidad, puedes elegir «Sin Agrupaciones».'
              )
            ),
            CardContent(h, { class: tw`flex flex-col gap-2` }).children(
              OptionSelect(h, {
                key: 'grouping-word',
                props: {
                  label: 'Agrupación de la Unidad residencial',
                  value: h.props.groupingWord ?? NO_GROUPINGS,
                  options: GROUPING_WORD_OPTIONS,
                  disabled: h.isRunning(UpdateGroupingWord),
                },
                onEmit: ({ value }) =>
                  isGroupingOption(value)
                    ? UnitSettingsPanelMessage.PickedGroupingWord({
                        groupingWord: value === NO_GROUPINGS ? null : value,
                      })
                    : undefined,
              }),
              h
                .p(
                  'El cambio se guarda al elegir una opción. Los Apartamentos conservan su número y su grupo actual.'
                )
                .class('text-xs text-muted-foreground')
            )
          )
      )
      .class('contents'),
});

/** The Ajustes section with its Command. */
export const UnitSettingsPanel = UnitSettingsPanelNoDeps.pipe(
  Component.provide(UpdateGroupingWord.layer)
);
