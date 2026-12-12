import { Effect, Predicate, Schema } from 'effect';
import { Command, UiSchema } from 'effect/ui';
import type { Html } from 'effect/ui/html';
import { Toaster } from 'effect/ui/kit';

import { Id } from '@repo/backend/id';
import refs from '@repo/backend/refs';
import * as MembershipsShared from '@repo/backend/shared/memberships';
import { Badge, Button, Icon, cn, icons, tw } from '@repo/ui';

import { showToast, toastedMutation } from '#common/commands/Toasts';
import { OptionSelect } from '#common/components/OptionSelect';
import { InitialsAvatar } from '#common/components/PageParts';
import {
  type GroupingWord,
  type MembershipSummary,
  OCCUPANCY_TYPE_OPTIONS,
  formatApartmentLabel,
  formatInvitationDelivery,
  formatMemberName,
  formatMembershipStatus,
  formatOccupancyType,
  formatRole,
  initialsOf,
  isInvitationExpired,
} from '#domain/UnitAccess';
import * as Confect from '#session/services/Confect';

const MembershipId = Id('memberships');
const isOccupancyType = Schema.is(MembershipsShared.OccupancyType);

/** Sends the Invitación again; an expired one gets another 30 days. */
export class ResendInvitation extends Command.Service<ResendInvitation>()(
  'memberships/ResendInvitation',
  { args: { membershipId: MembershipId }, group: ['membershipId'] }
) {
  static readonly layer = this.toLayer(
    toastedMutation(
      (args) =>
        Confect.mutation(refs.public.memberships.resendInvitation, args),
      'Solicitud de reenvío registrada.'
    )
  );
}

/** Changes an active Residente's Tipo de ocupación. */
export class UpdateOccupancyType extends Command.Service<UpdateOccupancyType>()(
  'memberships/UpdateOccupancyType',
  {
    args: MembershipsShared.UpdateOccupancyTypeDto.fields,
    group: ['membershipId'],
  }
) {
  static readonly layer = this.toLayer(
    toastedMutation(
      (args) =>
        Confect.mutation(refs.public.memberships.updateOccupancyType, args),
      'Tipo de ocupación actualizado.'
    )
  );
}

/** Copies `/app` for an Invitación without email, falling back to an info toast. */
export class CopyAppLink extends Command.Service<CopyAppLink>()(
  'memberships/CopyAppLink',
  { args: { membershipId: MembershipId }, group: ['membershipId'] }
) {
  static readonly layer = this.toLayer(
    Effect.map(Toaster, (toaster) => () => {
      const link = new URL('/app', globalThis.location.origin).href;
      // Write starts synchronously inside the click's user activation.
      return Effect.tryPromise(() =>
        globalThis.navigator.clipboard.writeText(link)
      ).pipe(
        Effect.match({
          onSuccess: () => ({
            type: 'success' as const,
            title: 'Enlace de la app copiado.',
            description:
              'La persona debe iniciar sesión con el correo invitado y aceptar la Invitación.',
          }),
          onFailure: () => ({
            type: 'info' as const,
            title: 'Comparte este enlace',
            description: link,
          }),
        }),
        Effect.flatMap((toast) => showToast(toaster, toast)),
        Effect.uninterruptible
      );
    })
  );
}

export const MembershipAction = UiSchema.TaggedEnum({
  ClickedResend: {},
  ClickedCopy: {},
  PickedOccupancy: { occupancyType: MembershipsShared.OccupancyType },
});
export type MembershipAction = typeof MembershipAction.Type;

/** One row of the Administrador's Membresías list. */
export const MembershipListItem = <M>(
  h: Html.H<M>,
  options: {
    readonly membership: MembershipSummary;
    readonly groupingWord: GroupingWord;
    readonly isOwnMembership: boolean;
    readonly now: number;
    readonly busy: boolean;
    readonly onAction: (action: MembershipAction) => M;
    readonly onRemove: M;
  }
) => {
  const { membership, groupingWord, isOwnMembership, now, busy } = options;
  const isPending = membership.status === 'pending';
  const isActive = membership.status === 'active';
  const isRevoked = membership.status === 'revoked';
  const isEmailMissing =
    membership.invitationDelivery === 'skipped' ||
    membership.invitationDelivery === 'failed';
  const canCopyLink =
    isPending && !isInvitationExpired(membership, now) && isEmailMissing;
  const isOwnAdmin = isOwnMembership && membership.role === 'administrator';
  const canRevoke = isActive && !isOwnAdmin;
  const { occupancyType } = membership;
  const canEditOccupancy =
    isActive &&
    membership.role === 'resident' &&
    Predicate.isNotUndefined(occupancyType);
  const statusVariant = isActive
    ? 'success'
    : isPending
      ? 'warning'
      : 'outline';
  const action = (
    variant: 'outline' | 'ghost',
    icon: Icon,
    label: string,
    message: M
  ) =>
    Button(h, { variant, size: 'sm', disabled: busy })
      .on('click', message)
      .children(Icon(h, icon), label);

  const details = h
    .div(
      h
        .p(
          h.span(formatMemberName(membership)).class('truncate font-medium'),
          isOwnMembership && Badge(h, { variant: 'outline' }).children('Tú')
        )
        .class('flex flex-wrap items-center gap-x-2 gap-y-1'),
      h.p(membership.email).class('truncate text-sm text-muted-foreground'),
      h
        .p(
          h
            .span(formatRole(membership.role))
            .class('font-medium text-foreground'),
          Predicate.isNotNull(membership.apartment) &&
            h.span(formatApartmentLabel(membership.apartment, groupingWord)),
          !canEditOccupancy &&
            Predicate.isNotUndefined(occupancyType) &&
            h.span(formatOccupancyType(occupancyType))
        )
        .class(
          'flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground'
        ),
      isPending &&
        h
          .p(
            Icon(h, icons.MailQuestion, { class: tw`size-3.5 shrink-0` }),
            formatInvitationDelivery(membership.invitationDelivery)
          )
          .class('flex items-center gap-1.5 text-xs text-muted-foreground')
    )
    .class('flex min-w-0 flex-col gap-0.5');

  const canRemove = isPending || canRevoke;
  const controls =
    !isRevoked &&
    h
      .div(
        Badge(h, { variant: statusVariant }).children(
          formatMembershipStatus(membership, now)
        ),
        canEditOccupancy &&
          OptionSelect(h, {
            key: `occupancy-${membership._id}`,
            props: {
              label: `Tipo de ocupación de ${membership.name}`,
              hideLabel: true,
              value: occupancyType,
              options: OCCUPANCY_TYPE_OPTIONS,
              disabled: busy,
            },
            onEmit: ({ value }) => {
              const changed = isOccupancyType(value) && value !== occupancyType;
              return changed
                ? options.onAction(
                    MembershipAction.PickedOccupancy({ occupancyType: value })
                  )
                : undefined;
            },
          }),
        canCopyLink &&
          action(
            'outline',
            icons.Link2,
            'Copiar enlace',
            options.onAction(MembershipAction.ClickedCopy())
          ),
        isPending &&
          action(
            'outline',
            icons.Send,
            'Reenviar',
            options.onAction(MembershipAction.ClickedResend())
          ),
        canRemove &&
          action(
            'ghost',
            icons.UserX,
            isPending ? 'Retirar' : 'Revocar',
            options.onRemove
          )
      )
      .class(
        'flex flex-wrap items-center gap-2 pl-13 md:max-w-1/2 md:justify-end md:pl-0'
      );

  return h
    .li(
      h
        .div(
          InitialsAvatar(h, { initials: initialsOf(membership.name) }),
          details
        )
        .class('flex min-w-0 flex-1 items-center gap-3'),
      controls
    )
    .key(membership._id)
    .class(
      cn(
        'flex flex-col gap-3 p-4 md:flex-row md:items-center md:gap-4',
        isRevoked && 'opacity-70'
      )
    );
};
