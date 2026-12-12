/** Backend projections and Spanish display formatters for `/app`. */
import type { Ref } from '@confect/core';
import * as Predicate from 'effect/Predicate';

import type refs from '@repo/backend/refs';
import * as MembershipsShared from '@repo/backend/shared/memberships';

export { isInvitationExpired } from '@repo/backend/shared/memberships';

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

const ROLE_LABELS: Record<Role, string> = {
  resident: 'Residente',
  gatekeeper: 'Portero',
  administrator: 'Administrador',
};

const OCCUPANCY_TYPE_LABELS: Record<OccupancyType, string> = {
  owner: 'Propietario',
  tenant: 'Arrendatario',
};

const MEMBERSHIP_STATUS_LABELS: Record<
  Exclude<MembershipStatus, 'pending'>,
  string
> = {
  active: 'Activa',
  revoked: 'Revocada',
  rejected: 'Rechazada',
  withdrawn: 'Retirada',
};

const INVITATION_DELIVERY_LABELS: Record<InvitationDelivery, string> = {
  sending: 'Enviando Invitación…',
  sent: 'Invitación enviada',
  skipped: 'Sin correo: este entorno no envía Invitaciones',
  failed: 'No se pudo enviar la Invitación',
};

const APARTMENT_REMOVAL_LABELS: Record<ApartmentRemoval, string> = {
  deleted: 'Apartamento eliminado.',
  deactivated:
    'El Apartamento ya tuvo Membresías, así que se desactivó en lugar de eliminarse.',
};

const UNIT_ACCESS_ERROR_MESSAGES: Record<UnitAccessError['_tag'], string> = {
  'Authentication/NoUserIdentityFoundError':
    'Tu sesión terminó. Vuelve a iniciar sesión.',
  ExternalProviderError:
    'No pudimos comunicarnos con el servicio de acceso. Inténtalo de nuevo.',
  'Memberships/NoActiveResidentialUnitError':
    'Tu sesión no está en una Unidad residencial. Vuelve a entrar a la unidad.',
  'Memberships/MembershipRequiredError':
    'No tienes una Membresía activa en esta Unidad residencial.',
  'Memberships/RoleRequiredError':
    'Solo un Administrador de la Unidad residencial puede hacer esto.',
  'Memberships/MembershipNotFoundError':
    'Esa Membresía ya no existe en esta Unidad residencial.',
  'Memberships/InvalidResidentAssignmentError':
    'Un Residente necesita un Apartamento y un Tipo de ocupación; los demás Roles no los llevan.',
  'Memberships/DuplicateMembershipError':
    'Ese correo ya tiene una Membresía pendiente o activa con ese Rol y Apartamento.',
  'Memberships/InvitationNotFoundError':
    'Esta Invitación ya no está disponible.',
  'Memberships/InvitationExpiredError':
    'La Invitación caducó. Pide a la administración de la unidad que la reenvíe.',
  'Memberships/EmailNotVerifiedError':
    'Verifica tu correo antes de aceptar la Invitación.',
  'Memberships/CannotRevokeOwnMembershipError':
    'No puedes revocar tu propia Membresía de Administrador.',
  'Apartments/ApartmentNotFoundError':
    'Ese Apartamento ya no existe en esta Unidad residencial.',
  'Apartments/DuplicateApartmentError':
    'Ya existe un Apartamento con esa Agrupación y ese número.',
  'Apartments/ApartmentInUseError':
    'El Apartamento tiene Membresías pendientes o activas. Revócalas o retíralas antes de eliminarlo.',
};

export const formatRole = (role: Role): string => ROLE_LABELS[role];

export const formatOccupancyType = (occupancyType: OccupancyType): string =>
  OCCUPANCY_TYPE_LABELS[occupancyType];

export const ROLE_OPTIONS = MembershipsShared.ROLES.map((value) => ({
  value,
  label: ROLE_LABELS[value],
}));

export const OCCUPANCY_TYPE_OPTIONS = MembershipsShared.OCCUPANCY_TYPES.map(
  (value) => ({ value, label: OCCUPANCY_TYPE_LABELS[value] })
);

/** Capitalizes the unit's grouping word, e.g. `"torre"` -> `"Torre"`. */
export const formatGroupingWord = (
  groupingWord: NonNullable<GroupingWord>
): string => `${groupingWord.charAt(0).toUpperCase()}${groupingWord.slice(1)}`;

/** `"Torre 3 · Apto 501"`, `"3 · Apto 501"`, or `"Apto 501"`. */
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

export const formatRoleWithApartment = (
  membership: {
    readonly role: Role;
    readonly apartment: ApartmentLabel | null;
  },
  groupingWord: GroupingWord
): string => {
  const role = ROLE_LABELS[membership.role];
  return Predicate.isNull(membership.apartment)
    ? role
    : `${role} · ${formatApartmentLabel(membership.apartment, groupingWord)}`;
};

export const formatMemberName = (
  membership: Pick<MembershipSummary, 'name' | 'status'>
): string =>
  membership.status === 'revoked'
    ? `${membership.name} (revocada)`
    : membership.name;

export const formatMembershipStatus = (
  membership: Pick<MembershipSummary, 'status' | 'invitationExpiresAt'>,
  now: number
): string =>
  membership.status === 'pending'
    ? MembershipsShared.isInvitationExpired(membership, now)
      ? 'Caducada'
      : 'Pendiente'
    : MEMBERSHIP_STATUS_LABELS[membership.status];

export const formatInvitationDelivery = (
  delivery: InvitationDelivery
): string => INVITATION_DELIVERY_LABELS[delivery];

export const formatApartmentRemoval = (removal: ApartmentRemoval): string =>
  APARTMENT_REMOVAL_LABELS[removal];

export const formatUnitAccessError = (
  error: Pick<UnitAccessError, '_tag'>
): string => UNIT_ACCESS_ERROR_MESSAGES[error._tag];

/** Up to two initials of a recorded name, `"?"` for a blank one. */
export const initialsOf = (name: string): string =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || '?';
