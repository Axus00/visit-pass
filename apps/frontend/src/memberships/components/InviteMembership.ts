import { Option, Predicate, Schema } from 'effect';
import { Command, Component, UiSchema, Validation } from 'effect/ui';
import { Html } from 'effect/ui/html';

import refs from '@repo/backend/refs';
import * as ApartmentsShared from '@repo/backend/shared/apartments';
import * as MembershipsShared from '@repo/backend/shared/memberships';
import * as ResidentialUnitsShared from '@repo/backend/shared/residentialUnits';

import { toastedMutation } from '#common/commands/Toasts';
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

const { email: emailSchema, name: nameSchema } =
  MembershipsShared.InviteMembershipDto.fields;
const EMAIL_ERROR = 'Escribe un correo válido.';
const NAME_ERROR = 'Escribe el nombre.';

/** Invite form validation; only a Residente requires an Apartamento. */
export const InviteForm = Validation.make(
  {
    email: {
      required: EMAIL_ERROR,
      rules: [Validation.Rule.fromSchema(emailSchema, EMAIL_ERROR)],
    },
    name: {
      required: NAME_ERROR,
      rules: [Validation.Rule.fromSchema(nameSchema, NAME_ERROR)],
    },
    role: { value: MembershipsShared.Role },
    apartmentId: {
      required: (values) =>
        values.role === 'resident' ? 'Elige un Apartamento.' : false,
    },
    occupancyType: { value: MembershipsShared.OccupancyType },
  },
  { mode: 'onSubmit' }
);

const INITIAL_FORM = InviteForm.init({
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

const isRole = Schema.is(MembershipsShared.Role);
const isOccupancyType = Schema.is(MembershipsShared.OccupancyType);
const isActiveApartment = (apartment: Apartment) =>
  Predicate.isUndefined(apartment.deactivatedAt);

export const InviteMembershipMessage = UiSchema.TaggedEnum({
  RequestedClose: {},
  ChangedField: {
    name: Schema.Literals(['email', 'name', 'apartmentId']),
    value: Schema.String,
  },
  PickedRole: { role: MembershipsShared.Role },
  PickedOccupancyType: { occupancyType: MembershipsShared.OccupancyType },
  Submitted: {},
  Settled: { ok: Schema.Boolean },
});

/** Tells the parent the dialog closed (dismissed, cancelled or invited). */
export const InviteMembershipDialogEvents = UiSchema.TaggedEnum({
  Closed: {},
});

/** Creates the Membresía pendiente and toasts the outcome. */
export class InviteMembershipCall extends Command.Service<InviteMembershipCall>()(
  'memberships/InviteMembership',
  {
    args: MembershipsShared.InviteMembershipDto.fields,
    success: Schema.Boolean,
  }
) {
  static readonly layer = this.toLayer(
    toastedMutation(
      (invitation) =>
        Confect.mutation(refs.public.memberships.invite, invitation),
      ({ name }) => `Invitaste a ${name}.`
    )
  );
}

/** "Invitar persona" dialog; renders as a bottom sheet when `mobile` is true. */
export const InviteMembershipDialogNoDeps = Html.component({
  name: 'InviteMembershipDialog',
  props: Schema.Struct({
    open: Schema.Boolean,
    apartments: Schema.Array(ApartmentsShared.ApartmentsDocSchema),
    groupingWord: ResidentialUnitsShared.GroupingWord,
    mobile: Schema.Boolean,
  }),
  model: Schema.Struct({ pending: Schema.Boolean, form: InviteForm.State }),
  message: InviteMembershipMessage,
  events: InviteMembershipDialogEvents,
}).make({
  init: () => ({ pending: false, form: INITIAL_FORM }),
  update: {
    RequestedClose: ($) =>
      $.evolve({ form: INITIAL_FORM }).emit(
        InviteMembershipDialogEvents.Closed()
      ),
    ChangedField: ($, { name, value }) =>
      $.evolve({ form: InviteForm.change(name, value) }),
    PickedRole: ($, { role }) =>
      $.evolve({ form: InviteForm.change('role', role) }),
    PickedOccupancyType: ($, { occupancyType }) =>
      $.evolve({ form: InviteForm.change('occupancyType', occupancyType) }),
    Submitted: ($) => {
      // Ctrl/Cmd+Enter still fires while the submit button is disabled.
      if ($.model.pending) return $.model;

      const form = InviteForm.submit($.model.form);
      const values = InviteForm.validate(form).value;
      if (Option.isNone(values)) return $.evolve({ form });

      const { name, email, role, apartmentId, occupancyType } = values.value;
      const apartment = $.props.apartments.find(
        (candidate) =>
          isActiveApartment(candidate) && candidate._id === apartmentId
      );
      const hasApartment =
        role === 'resident' && Predicate.isNotUndefined(apartment);
      const residentAssignment = hasApartment
        ? { apartmentId: apartment._id, occupancyType }
        : {};

      return $.evolve({ form, pending: true }).run(
        InviteMembershipCall.make({
          name: name.trim(),
          email: email.trim(),
          role,
          ...residentAssignment,
        }).pipe(Command.map((ok) => InviteMembershipMessage.Settled({ ok })))
      );
    },
    Settled: ($, { ok }) =>
      ok
        ? $.evolve({ pending: false, form: INITIAL_FORM }).emit(
            InviteMembershipDialogEvents.Closed()
          )
        : $.evolve({ pending: false }),
  },
  view: (h, model) => {
    const { fields } = InviteForm.validate(model.form);
    const apartmentOptions = h.props.apartments
      .filter(isActiveApartment)
      .map((apartment) => ({
        value: apartment._id,
        label: formatApartmentLabel(apartment, h.props.groupingWord),
      }));
    const hasApartments = apartmentOptions.length > 0;
    const { role, apartmentId, occupancyType } = model.form.values;
    const residentFields =
      role === 'resident' &&
      h
        .div(
          OptionSelect(h, {
            key: 'apartment',
            props: {
              label: 'Apartamento',
              value: apartmentId === '' ? null : apartmentId,
              options: apartmentOptions,
              placeholder: hasApartments
                ? 'Elige un Apartamento'
                : 'Primero crea un Apartamento',
              disabled: !hasApartments,
              error:
                fields.apartmentId._tag === 'Invalid'
                  ? fields.apartmentId.errors[0]
                  : null,
            },
            onEmit: ({ value }) =>
              InviteMembershipMessage.ChangedField({
                name: 'apartmentId',
                value,
              }),
          }),
          OptionSelect(h, {
            key: 'occupancy',
            props: {
              label: 'Tipo de ocupación',
              value: occupancyType,
              options: OCCUPANCY_TYPE_OPTIONS,
            },
            onEmit: ({ value }) =>
              isOccupancyType(value)
                ? InviteMembershipMessage.PickedOccupancyType({
                    occupancyType: value,
                  })
                : undefined,
          })
        )
        .class('grid gap-4 sm:grid-cols-2');

    return FormDialog(h, {
      key: 'invite',
      open: h.props.open,
      mobile: h.props.mobile,
      title: 'Invitar persona',
      description:
        'Usa el correo con el que la persona iniciará sesión. Para activar su Membresía, deberá aceptar la Invitación en la app.',
      onClose: InviteMembershipMessage.RequestedClose(),
      onSubmit: InviteMembershipMessage.Submitted(),
      body: [
        h
          .div(
            InputField(h, {
              name: 'email',
              label: 'Correo',
              field: fields.email,
              onInput: InviteMembershipMessage.ChangedField,
              attrs: {
                autofocus: '',
                placeholder: 'nombre@correo.com',
                type: 'email',
                inputmode: 'email',
                autocapitalize: 'none',
              },
            }),
            InputField(h, {
              name: 'name',
              label: 'Nombre',
              field: fields.name,
              onInput: InviteMembershipMessage.ChangedField,
              attrs: {
                placeholder: 'Nombre y apellido',
                maxlength: String(MembershipsShared.NAME_MAX_LENGTH),
              },
            }),
            OptionSelect(h, {
              key: 'role',
              props: { label: 'Rol', value: role, options: ROLE_OPTIONS },
              onEmit: ({ value }) =>
                isRole(value)
                  ? InviteMembershipMessage.PickedRole({ role: value })
                  : undefined,
            }),
            residentFields,
            h
              .p(ROLE_HINTS[role])
              .class(
                'rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground'
              )
          )
          .class('flex flex-col gap-4 pb-1'),
      ],
      pending: model.pending,
      submitLabel: 'Invitar',
    });
  },
});

/** The invite dialog wired with its Command. */
export const InviteMembershipDialog = InviteMembershipDialogNoDeps.pipe(
  Component.provide(InviteMembershipCall.layer)
);
