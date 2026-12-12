/**
 * The `/app` screen's vocabulary: the backend projections it reads, and the
 * Spanish text it shows for Roles, Apartamentos, statuses and typed failures.
 * Ported from the React `unit-access.models.ts`, text unchanged.
 */
import type { Ref } from '@confect/core';
import * as Match from 'effect/Match';
import * as Predicate from 'effect/Predicate';

import type refs from '@repo/backend/refs';
import * as MembershipsShared from '@repo/backend/shared/memberships';

export type MyAccess = NonNullable<
  Ref.Returns<typeof refs.public.memberships.myAccess>
>;
export type AccessibleUnit = MyAccess['units'][number];
export type PendingInvitation = MyAccess['pendingInvitations'][number];
export type ResidentialUnitId = AccessibleUnit['residentialUnit']['_id'];
export type GroupingWord = AccessibleUnit['residentialUnit']['groupingWord'];

export type MembershipSummary = Ref.Returns<
  typeof refs.public.memberships.list
>[number];
export type MembershipId = MembershipSummary['_id'];
export type Role = MembershipSummary['role'];
export type MembershipStatus = MembershipSummary['status'];
export type OccupancyType = NonNullable<MembershipSummary['occupancyType']>;
export type InvitationDelivery = MembershipSummary['invitationDelivery'];

export type Apartment = Ref.Returns<typeof refs.public.apartments.list>[number];
export type ApartmentId = Apartment['_id'];
export type ApartmentLabel = NonNullable<MembershipSummary['apartment']>;
export type ApartmentRemoval = Ref.Returns<
  typeof refs.public.apartments.remove
>;

/**
 * Every typed failure the `/app` screen can receive from the backend. Functions
 * whose failures another member already covers are left out.
 */
export type UnitAccessError =
  | Ref.Error<typeof refs.public.memberships.myAccess>
  | Ref.Error<typeof refs.public.memberships.accept>
  | Ref.Error<typeof refs.public.memberships.reject>
  | Ref.Error<typeof refs.public.memberships.ensureUnitAccess>
  | Ref.Error<typeof refs.public.memberships.list>
  | Ref.Error<typeof refs.public.memberships.invite>
  | Ref.Error<typeof refs.public.memberships.resendInvitation>
  | Ref.Error<typeof refs.public.memberships.revoke>
  | Ref.Error<typeof refs.public.apartments.list>
  | Ref.Error<typeof refs.public.apartments.create>
  | Ref.Error<typeof refs.public.apartments.rename>
  | Ref.Error<typeof refs.public.apartments.remove>;

export const formatRole = (role: Role): string =>
  Match.value(role).pipe(
    Match.when('resident', () => 'Residente'),
    Match.when('gatekeeper', () => 'Portero'),
    Match.when('administrator', () => 'Administrador'),
    Match.exhaustive
  );

export const formatOccupancyType = (occupancyType: OccupancyType): string =>
  Match.value(occupancyType).pipe(
    Match.when('owner', () => 'Propietario'),
    Match.when('tenant', () => 'Arrendatario'),
    Match.exhaustive
  );

export const ROLE_OPTIONS = MembershipsShared.ROLES.map((role) => ({
  value: role,
  label: formatRole(role),
}));

export const OCCUPANCY_TYPE_OPTIONS = MembershipsShared.OCCUPANCY_TYPES.map(
  (occupancyType) => ({
    value: occupancyType,
    label: formatOccupancyType(occupancyType),
  })
);

/** The unit's word for its Agrupaciones as a label: "Torre", "Manzana". */
export const formatGroupingWord = (
  groupingWord: NonNullable<GroupingWord>
): string => `${groupingWord.charAt(0).toUpperCase()}${groupingWord.slice(1)}`;

/**
 * "Torre 3 · Apto 501", or "Apto 501" without an Agrupación. An Agrupación
 * left over from before the unit dropped its word shows by its own name.
 */
export const formatApartmentLabel = (
  apartment: ApartmentLabel,
  groupingWord: GroupingWord
): string => {
  const number = `Apto ${apartment.number}`;

  if (Predicate.isNull(apartment.grouping)) return number;

  const grouping = Predicate.isNull(groupingWord)
    ? apartment.grouping
    : `${formatGroupingWord(groupingWord)} ${apartment.grouping}`;

  return `${grouping} · ${number}`;
};

/** "Residente · Torre 3 · Apto 501"; a Rol without Apartamento stands alone. */
export const formatRoleWithApartment = (
  membership: {
    readonly role: Role;
    readonly apartment: ApartmentLabel | null;
  },
  groupingWord: GroupingWord
): string => {
  const role = formatRole(membership.role);

  return Predicate.isNull(membership.apartment)
    ? role
    : `${role} · ${formatApartmentLabel(membership.apartment, groupingWord)}`;
};

/** A revoked Membresía keeps its name in the list, marked as such. */
export const formatMemberName = (
  membership: Pick<MembershipSummary, 'name' | 'status'>
): string =>
  membership.status === 'revoked'
    ? `${membership.name} (revocada)`
    : membership.name;

/** A Membresía pendiente past its date reads as "Caducada": no job flips its status. */
export const formatMembershipStatus = (
  membership: Pick<MembershipSummary, 'status' | 'invitationExpiresAt'>,
  now: number
): string =>
  Match.value(membership.status).pipe(
    Match.when('pending', () =>
      MembershipsShared.isInvitationExpired(membership, now)
        ? 'Caducada'
        : 'Pendiente'
    ),
    Match.when('active', () => 'Activa'),
    Match.when('revoked', () => 'Revocada'),
    Match.when('rejected', () => 'Rechazada'),
    Match.when('withdrawn', () => 'Retirada'),
    Match.exhaustive
  );

export const formatInvitationDelivery = (
  delivery: InvitationDelivery
): string =>
  Match.value(delivery).pipe(
    Match.when('sending', () => 'Enviando Invitación…'),
    Match.when('sent', () => 'Invitación enviada'),
    Match.when(
      'skipped',
      () => 'Sin correo: este entorno no envía Invitaciones'
    ),
    Match.when('failed', () => 'No se pudo enviar la Invitación'),
    Match.exhaustive
  );

/** Says whether removing deleted the Apartamento or only deactivated it. */
export const formatApartmentRemoval = (removal: ApartmentRemoval): string =>
  Match.value(removal).pipe(
    Match.when('deleted', () => 'Apartamento eliminado.'),
    Match.when(
      'deactivated',
      () =>
        'El Apartamento ya tuvo Membresías, así que se desactivó en lugar de eliminarse.'
    ),
    Match.exhaustive
  );

/** The message a toast shows for a typed backend failure. */
export const formatUnitAccessError = (
  error: Pick<UnitAccessError, '_tag'>
): string =>
  Match.value(error._tag).pipe(
    Match.when(
      'Authentication/NoUserIdentityFoundError',
      () => 'Tu sesión terminó. Vuelve a iniciar sesión.'
    ),
    Match.when(
      'ExternalProviderError',
      () =>
        'No pudimos comunicarnos con el servicio de acceso. Inténtalo de nuevo.'
    ),
    Match.when(
      'Memberships/NoActiveResidentialUnitError',
      () =>
        'Tu sesión no está en una Unidad residencial. Vuelve a entrar a la unidad.'
    ),
    Match.when(
      'Memberships/MembershipRequiredError',
      () => 'No tienes una Membresía activa en esta Unidad residencial.'
    ),
    Match.when(
      'Memberships/RoleRequiredError',
      () => 'Solo un Administrador de la Unidad residencial puede hacer esto.'
    ),
    Match.when(
      'Memberships/MembershipNotFoundError',
      () => 'Esa Membresía ya no existe en esta Unidad residencial.'
    ),
    Match.when(
      'Memberships/InvalidResidentAssignmentError',
      () =>
        'Un Residente necesita un Apartamento y un Tipo de ocupación; los demás Roles no los llevan.'
    ),
    Match.when(
      'Memberships/DuplicateMembershipError',
      () =>
        'Ese correo ya tiene una Membresía pendiente o activa con ese Rol y Apartamento.'
    ),
    Match.when(
      'Memberships/InvitationNotFoundError',
      () => 'Esta Invitación ya no está disponible.'
    ),
    Match.when(
      'Memberships/InvitationExpiredError',
      () =>
        'La Invitación caducó. Pide a la administración de la unidad que la reenvíe.'
    ),
    Match.when(
      'Memberships/EmailNotVerifiedError',
      () => 'Verifica tu correo antes de aceptar la Invitación.'
    ),
    Match.when(
      'Memberships/CannotRevokeOwnMembershipError',
      () => 'No puedes revocar tu propia Membresía de Administrador.'
    ),
    Match.when(
      'Apartments/ApartmentNotFoundError',
      () => 'Ese Apartamento ya no existe en esta Unidad residencial.'
    ),
    Match.when(
      'Apartments/DuplicateApartmentError',
      () => 'Ya existe un Apartamento con esa Agrupación y ese número.'
    ),
    Match.when(
      'Apartments/ApartmentInUseError',
      () =>
        'El Apartamento tiene Membresías pendientes o activas. Revócalas o retíralas antes de eliminarlo.'
    ),
    Match.exhaustive
  );

/** Up to two initials of a recorded name, "?" for a blank one. */
export const initialsOf = (name: string): string => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials = parts
    .slice(0, 2)
    .map((part) => part[0])
    .join('');

  return initials.toUpperCase() || '?';
};

/** A Membresía pendiente whose Invitación can no longer be accepted. */
export const isInvitationExpired = (
  membership: { readonly invitationExpiresAt: number },
  now: number
): boolean => MembershipsShared.isInvitationExpired(membership, now);
