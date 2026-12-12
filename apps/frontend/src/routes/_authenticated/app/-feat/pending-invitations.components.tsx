import { useState } from 'react';

import { useMutation } from '@confect/react';
import * as Result from 'effect/Result';
import { Check, MailOpen, X } from 'lucide-react';

import refs from '@repo/backend/refs';
import * as MembershipsShared from '@repo/backend/shared/memberships';
import { Badge, Button, Card, toast } from '@repo/ui';

import {
  type PendingInvitation,
  formatRoleWithApartment,
  formatUnitAccessError,
} from './unit-access.models';

/** The Membresías pendientes the signed-in Usuario still has to answer. */
export function PendingInvitations({
  invitations,
  now,
}: {
  invitations: ReadonlyArray<PendingInvitation>;
  now: number;
}) {
  return (
    <section className="flex flex-col gap-3" aria-label="Invitaciones">
      {invitations.map((invitation) => (
        <PendingInvitationCard
          key={invitation._id}
          invitation={invitation}
          now={now}
        />
      ))}
    </section>
  );
}

function PendingInvitationCard({
  invitation,
  now,
}: {
  invitation: PendingInvitation;
  now: number;
}) {
  const accept = useMutation(refs.public.memberships.accept);
  const reject = useMutation(refs.public.memberships.reject);
  const [isAnswering, setIsAnswering] = useState(false);

  const isExpired = MembershipsShared.isInvitationExpired(invitation, now);
  const { residentialUnit } = invitation;

  const acceptInvitation = async () => {
    setIsAnswering(true);
    const result = await accept({ membershipId: invitation._id });
    setIsAnswering(false);

    if (Result.isFailure(result)) {
      toast.error(formatUnitAccessError(result.failure));
      return;
    }

    toast.success(`Aceptaste la Invitación a ${residentialUnit.name}.`);
  };

  const rejectInvitation = async () => {
    setIsAnswering(true);
    const result = await reject({ membershipId: invitation._id });
    setIsAnswering(false);

    if (Result.isFailure(result)) {
      toast.error(formatUnitAccessError(result.failure));
      return;
    }

    toast.success('Rechazaste la Invitación.');
  };

  return (
    <Card className="flex-col gap-4 p-5 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-start gap-4">
        <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
          <MailOpen className="size-6" aria-hidden="true" />
        </span>
        <div className="flex min-w-0 flex-col gap-1">
          {isExpired ? (
            <Badge variant="outline">Caducada</Badge>
          ) : (
            <p className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">
              Invitación pendiente
            </p>
          )}
          <h2 className="text-base font-semibold wrap-anywhere">
            Te invitaron a {residentialUnit.name} como{' '}
            {formatRoleWithApartment(invitation, residentialUnit.groupingWord)}
          </h2>
          {isExpired ? (
            <p className="text-sm text-muted-foreground">
              Pide a la administración de la unidad que reenvíe esta Invitación.
            </p>
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          variant="outline"
          disabled={isAnswering}
          onClick={() => void rejectInvitation()}
        >
          <X aria-hidden="true" />
          No soy yo
        </Button>
        {isExpired ? null : (
          <Button
            disabled={isAnswering}
            onClick={() => void acceptInvitation()}
          >
            <Check aria-hidden="true" />
            Aceptar
          </Button>
        )}
      </div>
    </Card>
  );
}
