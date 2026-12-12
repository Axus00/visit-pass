import { useMutation } from '@confect/react';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';

import refs from '@repo/backend/refs';
import * as MembershipsShared from '@repo/backend/shared/memberships';
import { Button, toast } from '@repo/ui';

import * as CommonUI from '#modules/common-ui';
import * as Forms from '#modules/forms';

import {
  type Apartment,
  type GroupingWord,
  OCCUPANCY_TYPE_OPTIONS,
  type OccupancyType,
  type Role,
  formatApartmentLabel,
  formatRole,
  formatUnitAccessError,
  validateWith,
} from './unit-access.models';

type InviteMembershipFormValues = {
  name: string;
  email: string;
  role: Role;
  apartmentId: Apartment['_id'] | null;
  occupancyType: OccupancyType;
};

const DEFAULT_VALUES: InviteMembershipFormValues = {
  name: '',
  email: '',
  role: 'resident',
  apartmentId: null,
  occupancyType: 'owner',
};

const ROLE_OPTIONS = MembershipsShared.ROLES.map((role) => ({
  value: role,
  label: formatRole(role),
}));

const ROLE_HINTS = {
  resident:
    'Elige el Apartamento del Residente. El Tipo de ocupación no cambia sus permisos.',
  gatekeeper:
    'El Portero pertenece a la Unidad residencial y no necesita un Apartamento.',
  administrator:
    'El Administrador tiene los mismos permisos que tú en esta Unidad residencial.',
} satisfies Record<Role, string>;

/** Creates a Membresía pendiente; only a Residente takes Apartamento and Tipo de ocupación. */
export function InviteMembershipDialog({
  open,
  onOpenChange,
  apartments,
  groupingWord,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  apartments: ReadonlyArray<Apartment>;
  groupingWord: GroupingWord;
}) {
  const invite = useMutation(refs.public.memberships.invite);

  const apartmentOptions = apartments
    .filter((apartment) => Predicate.isUndefined(apartment.deactivatedAt))
    .map((apartment) => ({
      value: apartment._id,
      label: formatApartmentLabel(apartment, groupingWord),
    }));
  const hasApartments = apartmentOptions.length > 0;

  const form = Forms.useAppForm({
    defaultValues: DEFAULT_VALUES,
    onSubmit: async ({ value, formApi }) => {
      const residentAssignment =
        value.role === 'resident' && Predicate.isNotNull(value.apartmentId)
          ? {
              apartmentId: value.apartmentId,
              occupancyType: value.occupancyType,
            }
          : {};

      const result = await invite({
        name: value.name.trim(),
        email: value.email.trim(),
        role: value.role,
        ...residentAssignment,
      });

      if (Result.isFailure(result)) {
        toast.error(formatUnitAccessError(result.failure));
        return;
      }

      toast.success(`Invitaste a ${value.name.trim()}.`);
      formApi.reset();
      onOpenChange(false);
    },
  });

  const close = () => {
    form.reset();
    onOpenChange(false);
  };

  return (
    <CommonUI.FormDialog
      open={open}
      onOpenChange={(next) => (next ? onOpenChange(true) : close())}
      title="Invitar persona"
      description="Usa el correo con el que la persona iniciará sesión. Para activar su Membresía, deberá aceptar la Invitación en la app."
      onSubmit={() => void form.handleSubmit()}
      actions={
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={close}
                disabled={isSubmitting}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                Invitar
              </Button>
            </>
          )}
        </form.Subscribe>
      }
    >
      <div className="flex flex-col gap-4 pb-1">
        <form.AppField
          name="email"
          validators={{
            onSubmit: validateWith(
              MembershipsShared.InviteMembershipDto.fields.email,
              'Escribe un correo válido.'
            ),
          }}
        >
          {(field) => (
            <field.InputField
              label="Correo"
              autoFocus
              placeholder="nombre@correo.com"
              type="email"
              inputMode="email"
              autoComplete="off"
              autoCapitalize="none"
              required
            />
          )}
        </form.AppField>
        <form.AppField
          name="name"
          validators={{
            onSubmit: validateWith(
              MembershipsShared.InviteMembershipDto.fields.name,
              'Escribe el nombre.'
            ),
          }}
        >
          {(field) => (
            <field.InputField
              label="Nombre"
              placeholder="Nombre y apellido"
              maxLength={MembershipsShared.NAME_MAX_LENGTH}
              autoComplete="off"
              required
            />
          )}
        </form.AppField>
        <form.AppField name="role">
          {(field) => <field.SelectField label="Rol" options={ROLE_OPTIONS} />}
        </form.AppField>
        <form.Subscribe selector={(state) => state.values.role === 'resident'}>
          {(isResident) =>
            isResident ? (
              <div className="grid gap-4 sm:grid-cols-2">
                <form.AppField
                  name="apartmentId"
                  validators={{
                    onSubmit: ({ value, fieldApi }) => {
                      const isMissingApartment =
                        fieldApi.form.getFieldValue('role') === 'resident' &&
                        Predicate.isNull(value);

                      return isMissingApartment
                        ? 'Elige un Apartamento.'
                        : undefined;
                    },
                  }}
                >
                  {(field) => (
                    <field.SelectField
                      label="Apartamento"
                      options={apartmentOptions}
                      placeholder={
                        hasApartments
                          ? 'Elige un Apartamento'
                          : 'Primero crea un Apartamento'
                      }
                      disabled={!hasApartments}
                    />
                  )}
                </form.AppField>
                <form.AppField name="occupancyType">
                  {(field) => (
                    <field.SelectField
                      label="Tipo de ocupación"
                      options={OCCUPANCY_TYPE_OPTIONS}
                    />
                  )}
                </form.AppField>
              </div>
            ) : null
          }
        </form.Subscribe>
        <form.Subscribe selector={(state) => state.values.role}>
          {(role) => (
            <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
              {ROLE_HINTS[role]}
            </p>
          )}
        </form.Subscribe>
      </div>
    </CommonUI.FormDialog>
  );
}
