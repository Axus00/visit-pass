import { useState } from 'react';

import { QueryResult, useMutation, useQuery } from '@confect/react';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';

import refs from '@repo/backend/refs';
import { Badge, Button, Skeleton, toast } from '@repo/ui';

import * as CommonUI from '#modules/common-ui';
import * as Forms from '#modules/forms';

import { InviteMembershipDialog } from './invite-membership-dialog.components';
import {
  type GroupingWord,
  type MembershipId,
  type MembershipSummary,
  OCCUPANCY_TYPE_OPTIONS,
  type OccupancyType,
  formatInvitationDelivery,
  formatMemberName,
  formatMembershipStatus,
  formatRoleWithApartment,
  formatUnitAccessError,
} from './unit-access.models';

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
  const apartments = useQuery(refs.public.apartments.list, {});
  const revoke = useMutation(refs.public.memberships.revoke);
  const withdrawInvitation = useMutation(
    refs.public.memberships.withdrawInvitation
  );
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [selectedMembership, setSelectedMembership] =
    useState<MembershipSummary | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  if (QueryResult.isFailure(memberships))
    return (
      <p className="text-sm text-destructive" role="alert">
        {formatUnitAccessError(memberships.error)}
      </p>
    );

  if (!QueryResult.isSuccess(memberships))
    return <Skeleton className="h-40 w-full" />;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button onClick={() => setIsInviteOpen(true)}>Invitar</Button>
      </div>

      {memberships.value.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Esta Unidad residencial aún no tiene Membresías.
        </p>
      ) : (
        <ul className="flex flex-col divide-y rounded-md border">
          {memberships.value.map((membership) => (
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
      )}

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
  const isRevoked = membership.status === 'revoked';
  // The backend refuses it too: an Administrador cannot revoke their own Administrador Membresía.
  const isOwnAdministratorMembership =
    isOwnMembership && membership.role === 'administrator';
  const canRevoke = isActive && !isOwnAdministratorMembership;
  const canEditOccupancyType =
    isActive &&
    membership.role === 'resident' &&
    Predicate.isNotUndefined(membership.occupancyType);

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

  return (
    <li className="flex flex-col gap-3 px-4 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="truncate text-sm font-medium">
            {formatMemberName(membership)}
          </span>
          <span className="truncate text-sm text-muted-foreground">
            {membership.email}
          </span>
          <span className="text-sm text-muted-foreground">
            {formatRoleWithApartment(membership, groupingWord)}
          </span>
        </div>
        {isRevoked ? null : (
          <Badge variant={isActive ? 'default' : 'outline'}>
            {formatMembershipStatus(membership, now)}
          </Badge>
        )}
      </div>

      {isPending ? (
        <p className="text-xs text-muted-foreground">
          {formatInvitationDelivery(membership.invitationDelivery)}
        </p>
      ) : null}

      {canEditOccupancyType ? (
        <Forms.OptionSelect
          label="Tipo de ocupación"
          value={membership.occupancyType ?? null}
          options={OCCUPANCY_TYPE_OPTIONS}
          onValueChange={(occupancyType) =>
            void changeOccupancyType(occupancyType)
          }
          disabled={isBusy}
        />
      ) : null}

      {isPending ? (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={isBusy}
            onClick={() => onRemove(membership)}
          >
            Retirar
          </Button>
          <Button size="sm" disabled={isBusy} onClick={() => void resend()}>
            Reenviar
          </Button>
        </div>
      ) : null}

      {canRevoke ? (
        <div className="flex justify-end">
          <Button
            variant="destructive"
            size="sm"
            disabled={isBusy}
            onClick={() => onRemove(membership)}
          >
            Revocar
          </Button>
        </div>
      ) : null}
    </li>
  );
}
