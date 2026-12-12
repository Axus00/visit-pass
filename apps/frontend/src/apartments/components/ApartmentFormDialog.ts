import { Option, Predicate, Schema } from 'effect';
import { Command, Component, UiSchema, Validation } from 'effect/ui';
import { Html } from 'effect/ui/html';

import { Id } from '@repo/backend/id';
import refs from '@repo/backend/refs';
import * as ApartmentsShared from '@repo/backend/shared/apartments';
import * as ResidentialUnitsShared from '@repo/backend/shared/residentialUnits';

import { toastedMutation } from '#common/commands/Toasts';
import { FormDialog } from '#common/components/FormDialog';
import { InputField } from '#common/components/InputField';
import { formatGroupingWord } from '#domain/UnitAccess';
import * as Confect from '#session/services/Confect';

const NUMBER_MESSAGE = 'Escribe el número del Apartamento.';
const { grouping: groupingSchema, number: numberSchema } =
  ApartmentsShared.CreateApartmentDto.fields;

const GROUPING_MESSAGE = 'Escribe la Agrupación.';
const ApartmentForm = Validation.make(
  {
    grouping: {
      value: Schema.NullOr(Schema.String),
      required: GROUPING_MESSAGE,
      rules: [Validation.Rule.fromSchema(groupingSchema, GROUPING_MESSAGE)],
    },
    number: {
      required: NUMBER_MESSAGE,
      rules: [Validation.Rule.fromSchema(numberSchema, NUMBER_MESSAGE)],
    },
  },
  { mode: 'onSubmit' }
);

const TextFieldName = Schema.Literals(['grouping', 'number']);

export const ApartmentFormDialogMessage = UiSchema.TaggedEnum({
  RequestedCloseApartmentForm: {},
  ChangedTextField: { name: TextFieldName, value: Schema.String },
  SubmittedApartmentForm: {},
  SettledSave: { ok: Schema.Boolean },
});

/** Tells the parent the dialog is done: dismissed, cancelled or saved. */
export const ApartmentFormDialogEvents = UiSchema.TaggedEnum({ Closed: {} });

/** Creates or renames an Apartamento and toasts the outcome. */
export class SaveApartment extends Command.Service<SaveApartment>()(
  'apartments/SaveApartment',
  {
    args: {
      apartmentId: Schema.NullOr(Id('apartments')),
      ...ApartmentsShared.CreateApartmentDto.fields,
    },
    success: Schema.Boolean,
  }
) {
  static readonly layer = this.toLayer(
    toastedMutation(
      ({ apartmentId, ...label }) =>
        Predicate.isNotNull(apartmentId)
          ? Confect.mutation(refs.public.apartments.rename, {
              apartmentId,
              ...label,
            })
          : Confect.mutation(refs.public.apartments.create, label),
      ({ apartmentId }) =>
        Predicate.isNotNull(apartmentId)
          ? 'Apartamento actualizado.'
          : 'Apartamento creado.'
    )
  );
}

export const ApartmentFormDialogProps = Schema.Struct({
  open: Schema.Boolean,
  /** The Apartamento to rename; omitted or `null` adds a new one. */
  apartment: Schema.optional(
    Schema.NullOr(ApartmentsShared.ApartmentsDocSchema)
  ),
  /** The Agrupación the form starts with: the chosen group's, or `''`. */
  defaultGrouping: Schema.optional(Schema.String),
  groupingWord: ResidentialUnitsShared.GroupingWord,
  mobile: Schema.Boolean,
});

const initialForm = (props: typeof ApartmentFormDialogProps.Type) =>
  ApartmentForm.init({
    grouping: Predicate.isNull(props.groupingWord)
      ? null
      : (props.defaultGrouping ?? ''),
    number: props.apartment?.number ?? '',
  });

/** "Agregar Apartamento" or "Editar Apartamento". */
export const ApartmentFormDialogNoDeps = Html.component({
  name: 'ApartmentFormDialog',
  props: ApartmentFormDialogProps,
  model: Schema.Struct({ pending: Schema.Boolean, form: ApartmentForm.State }),
  message: ApartmentFormDialogMessage,
  events: ApartmentFormDialogEvents,
}).make({
  init: ($) => ({
    pending: false,
    form: initialForm($.props),
  }),
  update: {
    RequestedCloseApartmentForm: ($) =>
      $.evolve({ form: initialForm($.props) }).emit(
        ApartmentFormDialogEvents.Closed()
      ),
    ChangedTextField: ($, { name, value }) =>
      $.evolve({ form: ApartmentForm.change(name, value) }),
    SubmittedApartmentForm: ($) => {
      if ($.model.pending) return $.model;

      const form = ApartmentForm.submit($.model.form);
      const { value } = ApartmentForm.validate(form);
      if (Option.isNone(value)) return $.evolve({ form });
      const { grouping, number } = value.value;
      return $.evolve({ form, pending: true }).run(
        SaveApartment.make({
          apartmentId: $.props.apartment?._id ?? null,
          grouping: grouping?.trim() ?? null,
          number: number.trim(),
        }).pipe(
          Command.map((ok) => ApartmentFormDialogMessage.SettledSave({ ok }))
        )
      );
    },
    SettledSave: ($, { ok }) => {
      if (!ok) return $.evolve({ pending: false });
      return $.evolve({ pending: false, form: initialForm($.props) }).emit(
        ApartmentFormDialogEvents.Closed()
      );
    },
  },
  view: (h, model) => {
    const { groupingWord, mobile } = h.props;
    const isRenaming = Predicate.isNotNull(h.props.apartment ?? null);
    const { fields } = ApartmentForm.validate(model.form);

    const groupingLabel = Predicate.isNull(groupingWord)
      ? null
      : formatGroupingWord(groupingWord);

    return FormDialog(h, {
      key: 'apartment',
      open: h.props.open,
      mobile,
      title: isRenaming ? 'Editar Apartamento' : 'Agregar Apartamento',
      description: Predicate.isNull(groupingLabel)
        ? 'Un Apartamento se identifica por su número.'
        : 'Un Apartamento se identifica por su Agrupación y su número.',
      onClose: ApartmentFormDialogMessage.RequestedCloseApartmentForm(),
      onSubmit: ApartmentFormDialogMessage.SubmittedApartmentForm(),
      body: [
        h
          .div(
            Predicate.isNotNull(groupingLabel) &&
              InputField(h, {
                name: 'grouping',
                label: groupingLabel,
                field: fields.grouping,
                errorText: `Escribe la ${groupingLabel}.`,
                onInput: ApartmentFormDialogMessage.ChangedTextField,
                attrs: {
                  placeholder: '1, A, Norte',
                  maxlength: String(ApartmentsShared.GROUPING_MAX_LENGTH),
                },
              }),
            InputField(h, {
              name: 'number',
              label: 'Número',
              field: fields.number,
              onInput: ApartmentFormDialogMessage.ChangedTextField,
              attrs: {
                placeholder: '101',
                maxlength: String(ApartmentsShared.NUMBER_MAX_LENGTH),
              },
            })
          )
          .class('flex flex-col gap-4 pb-1'),
      ],
      pending: model.pending,
      submitLabel: isRenaming ? 'Guardar cambios' : 'Agregar',
    });
  },
});

/** The Apartamento form with its Command, as the Apartamentos panel draws it. */
export const ApartmentFormDialog = ApartmentFormDialogNoDeps.pipe(
  Component.provide(SaveApartment.layer)
);
