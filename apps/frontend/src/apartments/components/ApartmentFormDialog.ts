import type { Ref } from '@confect/core';
import { WebSocketClient } from '@confect/js';
import * as Effect from 'effect/Effect';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Schema from 'effect/Schema';
import { Command, Component, UiSchema, Validation } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Toaster } from 'effect/ui/kit';

import { Id } from '@repo/backend/id';
import refs from '@repo/backend/refs';
import * as ApartmentsShared from '@repo/backend/shared/apartments';
import * as ResidentialUnitsShared from '@repo/backend/shared/residentialUnits';
import { Button } from '@repo/ui';

import { failureToast, showToast } from '#memberships/commands/Toasts';
import { FormDialog } from '#memberships/components/FormDialog';
import { InputField } from '#memberships/components/InputField';
import {
  type GroupingWord,
  formatGroupingWord,
} from '#memberships/domain/UnitAccess';
import * as Confect from '#session/services/Confect';

const Rule = Validation.Rule;

const NUMBER_MESSAGE = 'Escribe el número del Apartamento.';

/**
 * The Apartamento form's rules and Spanish messages, from the React
 * validators: the backend's own schemas decide what passes. A unit without
 * Agrupaciones never checks the Agrupación, and its message names the
 * unit's word ("Escribe la Torre."), so there is one form per word.
 */
const makeApartmentForm = (groupingWord: GroupingWord) => {
  const groupingMessage = Predicate.isNull(groupingWord)
    ? null
    : `Escribe la ${formatGroupingWord(groupingWord)}.`;

  return Validation.make(
    {
      grouping: {
        required: groupingMessage ?? undefined,
        rules: Predicate.isNull(groupingMessage)
          ? []
          : [
              Rule.fromSchema(
                ApartmentsShared.CreateApartmentDto.fields.grouping,
                groupingMessage
              ),
            ],
      },
      number: {
        required: NUMBER_MESSAGE,
        rules: [
          Rule.fromSchema(
            ApartmentsShared.CreateApartmentDto.fields.number,
            NUMBER_MESSAGE
          ),
        ],
      },
    },
    { mode: 'onSubmit' }
  );
};

const apartmentForms = new Map(
  [null, ...ResidentialUnitsShared.GROUPING_WORDS].map(
    (groupingWord) => [groupingWord, makeApartmentForm(groupingWord)] as const
  )
);

/** The form for a unit's word; every word's form keeps the same `State`. */
const apartmentFormFor = (groupingWord: GroupingWord) =>
  apartmentForms.get(groupingWord) ?? makeApartmentForm(groupingWord);

const ApartmentFormState = makeApartmentForm(null).State;

const TextFieldName = Schema.Literals(['grouping', 'number']);

export const ApartmentFormDialogMessage = UiSchema.TaggedEnum({
  RequestedCloseApartmentForm: {},
  ChangedTextField: { name: TextFieldName, value: Schema.String },
  SubmittedApartmentForm: {},
  SucceededSaveApartment: {},
  FailedSaveApartment: {},
});

/** Tells the parent the dialog is done: dismissed, cancelled or saved. */
export const ApartmentFormDialogEvents = UiSchema.TaggedEnum({ Closed: {} });

/**
 * Creates an Apartamento, or renames the one given by `apartmentId`, and
 * toasts the outcome: "Apartamento creado." / "Apartamento actualizado." or
 * the typed refusal, such as `DuplicateApartmentError`.
 */
export class SaveApartment extends Command.Service<SaveApartment>()(
  'apartments/SaveApartment',
  {
    args: {
      apartmentId: Schema.NullOr(Id('apartments')),
      ...ApartmentsShared.CreateApartmentDto.fields,
    },
    success: ApartmentFormDialogMessage,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* WebSocketClient.WebSocketClient;
      const toaster = yield* Toaster;
      return ({ apartmentId, grouping, number }) => {
        const isRenaming = Predicate.isNotNull(apartmentId);
        const save: Effect.Effect<
          unknown,
          | Ref.Error<typeof refs.public.apartments.rename>
          | Ref.Error<typeof refs.public.apartments.create>
          | Confect.CallFailed,
          WebSocketClient.WebSocketClient
        > = isRenaming
          ? Confect.mutation(refs.public.apartments.rename, {
              apartmentId,
              grouping,
              number,
            })
          : Confect.mutation(refs.public.apartments.create, {
              grouping,
              number,
            });

        return save.pipe(
          Effect.matchEffect({
            onFailure: (error) =>
              Effect.as(
                showToast(toaster, failureToast(error)),
                ApartmentFormDialogMessage.FailedSaveApartment()
              ),
            onSuccess: () =>
              Effect.as(
                showToast(toaster, {
                  type: 'success',
                  title: isRenaming
                    ? 'Apartamento actualizado.'
                    : 'Apartamento creado.',
                }),
                ApartmentFormDialogMessage.SucceededSaveApartment()
              ),
          }),
          Effect.uninterruptible,
          Effect.provideService(WebSocketClient.WebSocketClient, client)
        );
      };
    })
  );
}

export const ApartmentFormDialogProps = Schema.Struct({
  /** The Apartamento to rename; `null` adds a new one. */
  apartment: Schema.NullOr(ApartmentsShared.ApartmentsDocSchema),
  /** The Agrupación the form starts with: the chosen group's, or `''`. */
  defaultGrouping: Schema.String,
  groupingWord: ResidentialUnitsShared.GroupingWord,
  mobile: Schema.Boolean,
});

/**
 * "Agregar Apartamento" or "Editar Apartamento", the React
 * `ApartmentFormDialog`, open from the moment it is drawn: the parent draws
 * it while it should show and drops it on `Closed`, which also discards its
 * values. A unit with Agrupaciones asks for the Agrupación and the number;
 * one without asks only for the number and always sends `null`. Values are
 * trimmed, and an invalid submit makes no call. While the save runs, both
 * buttons are disabled and Enter or Ctrl+Enter does nothing. A refusal
 * keeps the dialog open with its values; Escape, Cancelar or success closes
 * it. With `mobile` it is a bottom sheet.
 */
export const ApartmentFormDialogNoDeps = Html.component({
  name: 'ApartmentFormDialog',
  props: ApartmentFormDialogProps,
  model: Schema.Struct({
    pending: Schema.Boolean,
    form: ApartmentFormState,
  }),
  message: ApartmentFormDialogMessage,
  events: ApartmentFormDialogEvents,
}).make({
  init: ($) => ({
    pending: false,
    form: apartmentFormFor($.props.groupingWord).init({
      grouping: $.props.defaultGrouping,
      number: $.props.apartment?.number ?? '',
    }),
  }),
  update: {
    RequestedCloseApartmentForm: ($) =>
      $.emit(ApartmentFormDialogEvents.Closed()),
    ChangedTextField: ($, { name, value }) =>
      $.evolve({
        form: apartmentFormFor($.props.groupingWord).change(
          $.model.form,
          name,
          value
        ),
      }),
    SubmittedApartmentForm: ($) => {
      // Ctrl/Cmd+Enter reaches here even while the submit button is disabled.
      if ($.model.pending) return $.model;

      const { apartment, groupingWord } = $.props;
      const apartmentForm = apartmentFormFor(groupingWord);
      const form = apartmentForm.submit($.model.form);
      const values = apartmentForm.validate(form).value;
      if (Option.isNone(values)) return $.evolve({ form });

      // A unit without Agrupaciones always sends null.
      const hasGroupings = Predicate.isNotNull(groupingWord);
      return $.evolve({ form, pending: true }).run(
        SaveApartment.make({
          apartmentId: apartment?._id ?? null,
          grouping: hasGroupings ? values.value.grouping.trim() : null,
          number: values.value.number.trim(),
        })
      );
    },
    SucceededSaveApartment: ($) =>
      $.evolve({ pending: false }).emit(ApartmentFormDialogEvents.Closed()),
    FailedSaveApartment: ($) => $.evolve({ pending: false }),
  },
  view: (h, model) => {
    const { apartment, groupingWord, mobile } = h.props;
    const { fields } = apartmentFormFor(groupingWord).validate(model.form);
    const errorOf = (field: Validation.Field<string>) =>
      field._tag === 'Invalid' ? (field.errors[0] ?? null) : null;
    const isRenaming = Predicate.isNotNull(apartment);

    return FormDialog(h, {
      key: 'apartment',
      open: true,
      mobile,
      title: isRenaming ? 'Editar Apartamento' : 'Agregar Apartamento',
      description: Predicate.isNull(groupingWord)
        ? 'Un Apartamento se identifica por su número.'
        : 'Un Apartamento se identifica por su Agrupación y su número.',
      onClose: ApartmentFormDialogMessage.RequestedCloseApartmentForm(),
      onSubmit: ApartmentFormDialogMessage.SubmittedApartmentForm(),
      body: [
        h.div.class('flex flex-col gap-4 pb-1').children(
          Predicate.isNull(groupingWord)
            ? null
            : InputField(h, {
                id: h.id('grouping'),
                label: formatGroupingWord(groupingWord),
                required: true,
                error: errorOf(fields.grouping),
                value: model.form.values.grouping,
                onInput: (value) =>
                  ApartmentFormDialogMessage.ChangedTextField({
                    name: 'grouping',
                    value,
                  }),
                attrs: {
                  placeholder: '1, A, Norte',
                  maxlength: String(ApartmentsShared.GROUPING_MAX_LENGTH),
                  autocomplete: 'off',
                },
              }),
          InputField(h, {
            id: h.id('number'),
            label: 'Número',
            required: true,
            error: errorOf(fields.number),
            value: model.form.values.number,
            onInput: (value) =>
              ApartmentFormDialogMessage.ChangedTextField({
                name: 'number',
                value,
              }),
            attrs: {
              placeholder: '101',
              maxlength: String(ApartmentsShared.NUMBER_MAX_LENGTH),
              autocomplete: 'off',
            },
          })
        ),
      ],
      actions: [
        Button(h, { variant: 'outline', disabled: model.pending })
          .on('click', ApartmentFormDialogMessage.RequestedCloseApartmentForm())
          .children('Cancelar'),
        Button(h, { type: 'submit', disabled: model.pending }).children(
          isRenaming ? 'Guardar cambios' : 'Agregar'
        ),
      ],
    });
  },
});

/** The Apartamento form with its Command, as the Apartamentos panel draws it. */
export const ApartmentFormDialog = ApartmentFormDialogNoDeps.pipe(
  Component.provide(SaveApartment.layer)
);

const NewApartmentDialogMessage = UiSchema.TaggedEnum({
  ClosedApartmentForm: {},
});

/**
 * "Agregar Apartamento" with no Agrupación chosen: what Inicio opens, bound
 * to the workspace's `ApartmentFormDialogFeature` contract.
 */
export const NewApartmentDialog = Html.component({
  name: 'NewApartmentDialog',
  props: Schema.Struct({
    groupingWord: ResidentialUnitsShared.GroupingWord,
    mobile: Schema.Boolean,
  }),
  model: Schema.Struct({}),
  message: NewApartmentDialogMessage,
  events: ApartmentFormDialogEvents,
}).make({
  init: () => ({}),
  update: {
    ClosedApartmentForm: ($) => $.emit(ApartmentFormDialogEvents.Closed()),
  },
  view: (h) =>
    ApartmentFormDialog(h, {
      key: 'new-apartment',
      props: {
        apartment: null,
        defaultGrouping: '',
        groupingWord: h.props.groupingWord,
        mobile: h.props.mobile,
      },
      onEmit: {
        Closed: () => NewApartmentDialogMessage.ClosedApartmentForm(),
      },
    }),
});
