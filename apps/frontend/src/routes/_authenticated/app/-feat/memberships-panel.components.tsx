import { useState } from 'react';

import { QueryResult, useMutation, useQuery } from '@confect/react';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';
import {
  Link2,
  MailQuestion,
  Send,
  UserPlus,
  UserX,
  Users,
} from 'lucide-react';

import refs from '@repo/backend/refs';
import * as MembershipsShared from '@repo/backend/shared/memberships';
import {
  Badge,
  Button,
  Card,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
  cn,
  toast,
} from '@repo/ui';

import * as CommonUI from '#modules/common-ui';
import * as Forms from '#modules/forms';

import { initialsOf } from './formatting.utils';
import { InviteMembershipDialog } from './invite-membership-dialog.components';
import { EmptyState, InitialsAvatar, PageHeader } from './page.components';
import {
  type GroupingWord,
  type MembershipId,
  type MembershipSummary,
  OCCUPANCY_TYPE_OPTIONS,
  type OccupancyType,
  type Role,
  formatApartmentLabel,
  formatInvitationDelivery,
  formatMemberName,
  formatMembershipStatus,
  formatOccupancyType,
  formatRole,
  formatUnitAccessError,
} from './unit-access.models';

type RoleTab = Role | 'all';
type StatusFilter = MembershipSummary['status'] | 'expired' | 'all';

const ROLE_TABS = [
  { value: 'all', label: 'Todas' },
  { value: 'resident', label: 'Residentes' },
  { value: 'gatekeeper', label: 'Porteros' },
  { value: 'administrator', label: 'Administradores' },
] as const satisfies ReadonlyArray<{ value: RoleTab; label: string }>;

const STATUS_OPTIONS = [
  { value: 'all', label: 'Todos los estados' },
  { value: 'active', label: 'Activas' },
  { value: 'pending', label: 'Pendientes' },
  { value: 'expired', label: 'Caducadas' },
  { value: 'revoked', label: 'Revocadas' },
  { value: 'rejected', label: 'Rechazadas' },
  { value: 'withdrawn', label: 'Retiradas' },
] as const satisfies ReadonlyArray<{ value: StatusFilter; label: string }>;

/** The Administrador's view of every Membresía in the active Unidad residencial. */
export function MembershipsPanel({
  groupingWord,
  ownMembershipIds,
  now,
}: {
  groupingWord: GroupingWord;
  ownMembershipIds: ReadonlyArray<MembershipId>;
  now: number;
}) {
  const memberships = useQuery(refs.public.memberships.list, {});
  const revoke = useMutation(refs.public.memberships.revoke);
  const withdrawInvitation = useMutation(
    refs.public.memberships.withdrawInvitation
  );
  const [roleTab, setRoleTab] = useState<RoleTab>('all');
  const [status, setStatus] = useState<StatusFilter>('all');
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [selectedMembership, setSelectedMembership] =
    useState<MembershipSummary | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const apartments = useQuery(
    refs.public.apartments.list,
    isInviteOpen ? {} : 'skip'
  );

  const isWithdrawal = selectedMembership?.status === 'pending';

  const confirmRemoval = async (membership: MembershipSummary) => {
    setIsSubmitting(true);
    const remove = isWithdrawal ? withdrawInvitation : revoke;
    const result = await remove({ membershipId: membership._id });
    setIsSubmitting(false);

    if (Result.isFailure(result)) {
      toast.error(formatUnitAccessError(result.failure));
      return;
    }

    toast.success(
      isWithdrawal ? 'Invitación retirada.' : 'Membresía revocada.'
    );
    setSelectedMembership(null);
  };

  const list = (() => {
    if (QueryResult.isFailure(memberships))
      return (
        <p className="text-sm text-destructive" role="alert">
          {formatUnitAccessError(memberships.error)}
        </p>
      );

    if (!QueryResult.isSuccess(memberships))
      return (
        <Card className="gap-2 p-4">
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
          <Skeleton className="h-14" />
        </Card>
      );

    const filtered = memberships.value
      .filter((member) => {
        const matchesRole = roleTab === 'all' || member.role === roleTab;
        const isExpired =
          member.status === 'pending' &&
          MembershipsShared.isInvitationExpired(member, now);
        const matchesStatus =
          status === 'all' ||
          (isExpired ? 'expired' : member.status) === status;

        return matchesRole && matchesStatus;
      })
      .sort((left, right) => {
        const revokedOrder =
          Number(left.status === 'revoked') -
          Number(right.status === 'revoked');
        return revokedOrder || right.invitedAt - left.invitedAt;
      });

    if (filtered.length === 0)
      return (
        <EmptyState
          icon={Users}
          title="No hay Membresías con estos filtros"
          description="Cambia el Rol o el estado para ver otras Membresías."
          action={
            <Button
              variant="outline"
              onClick={() => {
                setRoleTab('all');
                setStatus('all');
              }}
            >
              Limpiar filtros
            </Button>
          }
        />
      );

    return (
      <Card className="gap-0 py-0">
        <ul className="flex flex-col divide-y">
          {filtered.map((membership) => (
            <MembershipListItem
              key={membership._id}
              membership={membership}
              groupingWord={groupingWord}
              isOwnMembership={ownMembershipIds.includes(membership._id)}
              now={now}
              onRemove={setSelectedMembership}
            />
          ))}
        </ul>
      </Card>
    );
  })();

  return (
    <div className="flex min-w-0 flex-col gap-6">
      <PageHeader
        eyebrow="Personas"
        title="Membresías"
        description="Residentes, Porteros y Administradores de la unidad. La Membresía se activa cuando la persona acepta la Invitación."
        actions={
          <Button onClick={() => setIsInviteOpen(true)}>
            <UserPlus aria-hidden="true" />
            Invitar persona
          </Button>
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <Tabs
            value={roleTab}
            onValueChange={(value) => setRoleTab(value as RoleTab)}
          >
            <TabsList aria-label="Filtrar por Rol">
              {ROLE_TABS.map((tab) => (
                <TabsTrigger key={tab.value} value={tab.value}>
                  {tab.label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
        <div className="shrink-0 sm:w-52">
          <Forms.OptionSelect
            label="Estado"
            hideLabel
            value={status}
            onValueChange={setStatus}
            options={STATUS_OPTIONS}
          />
        </div>
      </div>

      {list}

      <InviteMembershipDialog
        open={isInviteOpen}
        onOpenChange={setIsInviteOpen}
        apartments={QueryResult.isSuccess(apartments) ? apartments.value : []}
        groupingWord={groupingWord}
      />

      <CommonUI.FormDialog
        open={Predicate.isNotNull(selectedMembership)}
        onOpenChange={(open) => {
          if (open) return;

          setSelectedMembership(null);
        }}
        title={isWithdrawal ? 'Retirar Invitación' : 'Revocar Membresía'}
        description={
          isWithdrawal
            ? `Si retiras la Invitación, ${selectedMembership.email} ya no podrá aceptarla.`
            : `La Membresía de ${selectedMembership?.name ?? ''} se revoca de inmediato y no se puede deshacer. Volver a invitar a la persona crea una Membresía nueva.`
        }
        onSubmit={() => {
          // Ctrl/Cmd+Enter submits even while the button is disabled.
          if (isSubmitting) return;
          if (Predicate.isNull(selectedMembership)) return;

          void confirmRemoval(selectedMembership);
        }}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => setSelectedMembership(null)}
            >
              Cancelar
            </Button>
            <Button type="submit" variant="destructive" disabled={isSubmitting}>
              {isWithdrawal ? 'Retirar' : 'Revocar'}
            </Button>
          </>
        }
      >
        {null}
      </CommonUI.FormDialog>
    </div>
  );
}

function MembershipListItem({
  membership,
  groupingWord,
  isOwnMembership,
  now,
  onRemove,
}: {
  membership: MembershipSummary;
  groupingWord: GroupingWord;
  isOwnMembership: boolean;
  now: number;
  onRemove: (membership: MembershipSummary) => void;
}) {
  const resendInvitation = useMutation(
    refs.public.memberships.resendInvitation
  );
  const updateOccupancyType = useMutation(
    refs.public.memberships.updateOccupancyType
  );
  const [isBusy, setIsBusy] = useState(false);

  const isPending = membership.status === 'pending';
  const isActive = membership.status === 'active';
  const canCopyLink =
    isPending &&
    !MembershipsShared.isInvitationExpired(membership, now) &&
    (membership.invitationDelivery === 'skipped' ||
      membership.invitationDelivery === 'failed');
  const isRevoked = membership.status === 'revoked';
  // The backend refuses it too: an Administrador cannot revoke their own Administrador Membresía.
  const isOwnAdministratorMembership =
    isOwnMembership && membership.role === 'administrator';
  const canRevoke = isActive && !isOwnAdministratorMembership;
  const canEditOccupancyType =
    isActive &&
    membership.role === 'resident' &&
    Predicate.isNotUndefined(membership.occupancyType);

  const showOccupancyType =
    !canEditOccupancyType && Predicate.isNotUndefined(membership.occupancyType);

  const resend = async () => {
    setIsBusy(true);
    const result = await resendInvitation({ membershipId: membership._id });
    setIsBusy(false);

    if (Result.isFailure(result)) {
      toast.error(formatUnitAccessError(result.failure));
      return;
    }

    toast.success('Solicitud de reenvío registrada.');
  };

  const changeOccupancyType = async (occupancyType: OccupancyType) => {
    setIsBusy(true);
    const result = await updateOccupancyType({
      membershipId: membership._id,
      occupancyType,
    });
    setIsBusy(false);

    if (Result.isFailure(result)) {
      toast.error(formatUnitAccessError(result.failure));
      return;
    }

    toast.success('Tipo de ocupación actualizado.');
  };

  const copyAppLink = async () => {
    setIsBusy(true);
    const link = new URL('/app', window.location.origin).href;
    const copied = await Promise.resolve()
      .then(() => navigator.clipboard.writeText(link))
      .then(
        () => true,
        () => false
      );

    setIsBusy(false);
    if (!copied) {
      toast.info('Comparte este enlace', { description: link });
      return;
    }
    toast.success('Enlace de la app copiado.', {
      description:
        'La persona debe iniciar sesión con el correo invitado y aceptar la Invitación.',
    });
  };

  return (
    <li
      className={cn(
        'flex flex-col gap-3 p-4 md:flex-row md:items-center md:gap-4',
        isRevoked && 'opacity-70'
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <InitialsAvatar initials={initialsOf(membership.name)} />
        <div className="flex min-w-0 flex-col gap-0.5">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="truncate font-medium">
              {formatMemberName(membership)}
            </span>
            {isOwnMembership ? <Badge variant="outline">Tú</Badge> : null}
          </p>
          <p className="truncate text-sm text-muted-foreground">
            {membership.email}
          </p>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">
              {formatRole(membership.role)}
            </span>
            {Predicate.isNotNull(membership.apartment) ? (
              <span>
                {formatApartmentLabel(membership.apartment, groupingWord)}
              </span>
            ) : null}
            {showOccupancyType ? (
              <span>{formatOccupancyType(membership.occupancyType)}</span>
            ) : null}
          </p>
          {isPending ? (
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <MailQuestion className="size-3.5 shrink-0" aria-hidden="true" />
              {formatInvitationDelivery(membership.invitationDelivery)}
            </p>
          ) : null}
        </div>
      </div>
      {!isRevoked ? (
        <div className="flex flex-wrap items-center gap-2 pl-13 md:max-w-1/2 md:justify-end md:pl-0">
          <Badge
            variant={isActive ? 'success' : isPending ? 'warning' : 'outline'}
          >
            {formatMembershipStatus(membership, now)}
          </Badge>
          {canEditOccupancyType ? (
            <Forms.OptionSelect
              label={`Tipo de ocupación de ${membership.name}`}
              hideLabel
              value={membership.occupancyType ?? null}
              options={OCCUPANCY_TYPE_OPTIONS}
              onValueChange={(occupancyType) =>
                void changeOccupancyType(occupancyType)
              }
              disabled={isBusy}
            />
          ) : null}
          {canCopyLink ? (
            <Button
              variant="outline"
              size="sm"
              disabled={isBusy}
              onClick={() => void copyAppLink()}
            >
              <Link2 aria-hidden="true" />
              Copiar enlace
            </Button>
          ) : null}
          {isPending ? (
            <>
              <Button
                variant="outline"
                size="sm"
                disabled={isBusy}
                onClick={() => void resend()}
              >
                <Send aria-hidden="true" />
                Reenviar
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={isBusy}
                onClick={() => onRemove(membership)}
              >
                <UserX aria-hidden="true" />
                Retirar
              </Button>
            </>
          ) : null}
          {canRevoke ? (
            <Button
              variant="ghost"
              size="sm"
              disabled={isBusy}
              onClick={() => onRemove(membership)}
            >
              <UserX aria-hidden="true" />
              Revocar
            </Button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
