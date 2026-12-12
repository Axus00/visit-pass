import { WebSocketClient } from '@confect/js';
import * as Effect from 'effect/Effect';
import * as Option from 'effect/Option';
import * as Predicate from 'effect/Predicate';
import * as Schema from 'effect/Schema';
import { Command, Component, UiSchema, Validation } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Toaster } from 'effect/ui/kit';

import refs from '@repo/backend/refs';
import * as ApartmentsShared from '@repo/backend/shared/apartments';
import * as MembershipsShared from '@repo/backend/shared/memberships';
import * as ResidentialUnitsShared from '@repo/backend/shared/residentialUnits';
import { Button } from '@repo/ui';

import { failureToast, showToast } from '#common/commands/Toasts';
import { FormDialog } from '#common/components/FormDialog';
import { InputField } from '#common/components/InputField';
import { OptionSelect } from '#common/components/OptionSelect';
import {
  type Apartment,
  OCCUPANCY_TYPE_OPTIONS,
  ROLE_OPTIONS,
  type Role,
  formatApartmentLabel,
} from '#domain/UnitAccess';
import * as Confect from '#session/services/Confect';

const Rule = Validation.Rule;

/**
 * The invite form's rules and Spanish messages, from the React validators:
 * the backend's own schemas decide what passes. Only a Residente needs an
 * Apartamento.
 */
export const InviteForm = Validation.make(
  {
    email: {
      required: 'Escribe un correo válido.',
      rules: [
        Rule.fromSchema(
          MembershipsShared.InviteMembershipDto.fields.email,
          'Escribe un correo válido.'
        ),
      ],
    },
    name: {
      required: 'Escribe el nombre.',
      rules: [
        Rule.fromSchema(
          MembershipsShared.InviteMembershipDto.fields.name,
          'Escribe el nombre.'
        ),
      ],
    },
    role: { value: MembershipsShared.Role },
    // The id of the chosen Apartamento, `''` for none.
    apartmentId: {
      required: (values) =>
        values.role === 'resident' ? 'Elige un Apartamento.' : false,
    },
    occupancyType: { value: MembershipsShared.OccupancyType },
  },
  { mode: 'onSubmit' }
);

const emptyForm = () =>
  InviteForm.init({
    email: '',
    name: '',
    role: 'resident',
    apartmentId: '',
    occupancyType: 'owner',
  });

const ROLE_HINTS = {
  resident:
    'Elige el Apartamento del Residente. El Tipo de ocupación no cambia sus permisos.',
  gatekeeper:
    'El Portero pertenece a la Unidad residencial y no necesita un Apartamento.',
  administrator:
    'El Administrador tiene los mismos permisos que tú en esta Unidad residencial.',
} satisfies Record<Role, string>;

const TextFieldName = Schema.Literals(['email', 'name']);

export const InviteMembershipMessage = UiSchema.TaggedEnum({
  RequestedCloseInviteDialog: {},
  ChangedTextField: { name: TextFieldName, value: Schema.String },
  PickedRole: { value: Schema.String },
  PickedApartment: { value: Schema.String },
  PickedOccupancyType: { value: Schema.String },
  SubmittedInviteForm: {},
  SucceededInvite: {},
  FailedInvite: {},
});

/** Tells the parent the dialog is done: dismissed, cancelled or invited. */
export const InviteMembershipDialogEvents = UiSchema.TaggedEnum({
  Closed: {},
});

/**
 * Creates the Membresía pendiente and toasts the outcome: "Invitaste a …" or
 * the typed refusal, such as `DuplicateMembershipError`.
 */
export class InviteMembershipCall extends Command.Service<InviteMembershipCall>()(
  'memberships/InviteMembership',
  {
    args: MembershipsShared.InviteMembershipDto.fields,
    success: InviteMembershipMessage,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* WebSocketClient.WebSocketClient;
      const toaster = yield* Toaster;
      return (invitation) =>
        Confect.mutation(refs.public.memberships.invite, invitation).pipe(
          Effect.matchEffect({
            onFailure: (error) =>
              Effect.as(
                showToast(toaster, failureToast(error)),
                InviteMembershipMessage.FailedInvite()
              ),
            onSuccess: () =>
              Effect.as(
                showToast(toaster, {
                  type: 'success',
                  title: `Invitaste a ${invitation.name}.`,
                }),
                InviteMembershipMessage.SucceededInvite()
              ),
          }),
          Effect.uninterruptible,
          Effect.provideService(WebSocketClient.WebSocketClient, client)
        );
    })
  );
}

const isRole = Schema.is(MembershipsShared.Role);
const isOccupancyType = Schema.is(MembershipsShared.OccupancyType);

/** The Apartamentos a Residente can be invited to: the ones not deactivated. */
const activeApartments = (apartments: ReadonlyArray<Apartment>) =>
  apartments.filter((apartment) =>
    Predicate.isUndefined(apartment.deactivatedAt)
  );

/**
 * The "Invitar persona" dialog, the React `InviteMembershipDialog`. It shows
 * while `open` is true and plays its exit when `open` turns false; the parent
 * sets `open` back to false on `Closed`. Closing discards its values, as the
 * React form's reset did. A Membresía pendiente takes
 * a Correo, a Nombre and a Rol; only a Residente also takes one of the active
 * `apartments` and a Tipo de ocupación. An invalid submit makes no call.
 * While the invite runs, Invitar and Cancelar are disabled and Ctrl+Enter does
 * nothing. A refusal keeps the dialog open with its values; Escape, Cancelar
 * or success closes it. With `mobile` it is a bottom sheet.
 */
export const InviteMembershipDialogNoDeps = Html.component({
  name: 'InviteMembershipDialog',
  props: Schema.Struct({
    open: Schema.Boolean,
    apartments: Schema.Array(ApartmentsShared.ApartmentsDocSchema),
    groupingWord: ResidentialUnitsShared.GroupingWord,
    mobile: Schema.Boolean,
  }),
  model: Schema.Struct({
    pending: Schema.Boolean,
    form: InviteForm.State,
  }),
  message: InviteMembershipMessage,
  events: InviteMembershipDialogEvents,
}).make({
  init: () => ({ pending: false, form: emptyForm() }),
  update: {
    RequestedCloseInviteDialog: ($) =>
      $.evolve({ form: emptyForm() }).emit(
        InviteMembershipDialogEvents.Closed()
      ),
    ChangedTextField: ($, { name, value }) =>
      $.evolve({ form: InviteForm.change(name, value) }),
    PickedRole: ($, { value }) =>
      isRole(value)
        ? $.evolve({ form: InviteForm.change('role', value) })
        : $.model,
    PickedApartment: ($, { value }) =>
      $.evolve({ form: InviteForm.change('apartmentId', value) }),
    PickedOccupancyType: ($, { value }) =>
      isOccupancyType(value)
        ? $.evolve({ form: InviteForm.change('occupancyType', value) })
        : $.model,
    SubmittedInviteForm: ($) => {
      // Ctrl/Cmd+Enter reaches here even while the submit button is disabled.
      if ($.model.pending) return $.model;

      const form = InviteForm.submit($.model.form);
      const values = InviteForm.validate(form).value;
      if (Option.isNone(values)) return $.evolve({ form });

      const { name, email, role, apartmentId, occupancyType } = values.value;
      const apartment = activeApartments($.props.apartments).find(
        ({ _id }) => _id === apartmentId
      );
      const residentAssignment =
        role === 'resident' && Predicate.isNotUndefined(apartment)
          ? { apartmentId: apartment._id, occupancyType }
          : {};

      return $.evolve({ form, pending: true }).run(
        InviteMembershipCall.make({
          name: name.trim(),
          email: email.trim(),
          role,
          ...residentAssignment,
        })
      );
    },
    SucceededInvite: ($) =>
      $.evolve({ pending: false, form: emptyForm() }).emit(
        InviteMembershipDialogEvents.Closed()
      ),
    FailedInvite: ($) => $.evolve({ pending: false }),
  },
  view: (h, model) => {
    const { fields } = InviteForm.validate(model.form);
    const errorOf = <A>(field: Validation.Field<A>) =>
      field._tag === 'Invalid' ? field.errors[0] : null;
    const apartmentOptions = activeApartments(h.props.apartments).map(
      (apartment) => ({
        value: apartment._id,
        label: formatApartmentLabel(apartment, h.props.groupingWord),
      })
    );
    const hasApartments = apartmentOptions.length > 0;
    const { role } = model.form.values;

    return FormDialog(h, {
      key: 'invite',
      open: h.props.open,
      mobile: h.props.mobile,
      title: 'Invitar persona',
      description:
        'Usa el correo con el que la persona iniciará sesión. Para activar su Membresía, deberá aceptar la Invitación en la app.',
      onClose: InviteMembershipMessage.RequestedCloseInviteDialog(),
      onSubmit: InviteMembershipMessage.SubmittedInviteForm(),
      body: [
        h.div.class('flex flex-col gap-4 pb-1').children(
          InputField(h, {
            id: h.id('email'),
            label: 'Correo',
            required: true,
            error: errorOf(fields.email),
            value: model.form.values.email,
            onInput: (value) =>
              InviteMembershipMessage.ChangedTextField({
                name: 'email',
                value,
              }),
            attrs: {
              autofocus: '',
              placeholder: 'nombre@correo.com',
              type: 'email',
              inputmode: 'email',
              autocomplete: 'off',
              autocapitalize: 'none',
            },
          }),
          InputField(h, {
            id: h.id('name'),
            label: 'Nombre',
            required: true,
            error: errorOf(fields.name),
            value: model.form.values.name,
            onInput: (value) =>
              InviteMembershipMessage.ChangedTextField({
                name: 'name',
                value,
              }),
            attrs: {
              placeholder: 'Nombre y apellido',
              maxlength: String(MembershipsShared.NAME_MAX_LENGTH),
              autocomplete: 'off',
            },
          }),
          OptionSelect(h, {
            key: 'role',
            props: { label: 'Rol', value: role, options: ROLE_OPTIONS },
            onEmit: {
              Picked: ({ value }) =>
                InviteMembershipMessage.PickedRole({ value }),
            },
          }),
          role === 'resident'
            ? h.div.class('grid gap-4 sm:grid-cols-2').children(
                OptionSelect(h, {
                  key: 'apartment',
                  props: {
                    label: 'Apartamento',
                    value:
                      model.form.values.apartmentId === ''
                        ? null
                        : model.form.values.apartmentId,
                    options: apartmentOptions,
                    placeholder: hasApartments
                      ? 'Elige un Apartamento'
                      : 'Primero crea un Apartamento',
                    disabled: !hasApartments,
                    error: errorOf(fields.apartmentId),
                  },
                  onEmit: {
                    Picked: ({ value }) =>
                      InviteMembershipMessage.PickedApartment({ value }),
                  },
                }),
                OptionSelect(h, {
                  key: 'occupancy',
                  props: {
                    label: 'Tipo de ocupación',
                    value: model.form.values.occupancyType,
                    options: OCCUPANCY_TYPE_OPTIONS,
                  },
                  onEmit: {
                    Picked: ({ value }) =>
                      InviteMembershipMessage.PickedOccupancyType({ value }),
                  },
                })
              )
            : null,
          h.p
            .class(
              'rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground'
            )
            .children(ROLE_HINTS[role])
        ),
      ],
      actions: [
        Button(h, { variant: 'outline', disabled: model.pending })
          .on('click', InviteMembershipMessage.RequestedCloseInviteDialog())
          .children('Cancelar'),
        Button(h, { type: 'submit', disabled: model.pending }).children(
          'Invitar'
        ),
      ],
    });
  },
});

/**
 * The invite dialog with its Command: the Membresías panel draws it, and the
 * app provides it as `InviteMembershipDialogFeature` for Inicio.
 */
export const InviteMembershipDialog = InviteMembershipDialogNoDeps.pipe(
  Component.provide(InviteMembershipCall.layer)
);
