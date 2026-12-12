import { WebSocketClient } from '@confect/js';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Predicate from 'effect/Predicate';
import * as Schema from 'effect/Schema';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Toaster } from 'effect/ui/kit';

import { Id } from '@repo/backend/id';
import refs from '@repo/backend/refs';
import * as MembershipsShared from '@repo/backend/shared/memberships';
import * as ResidentialUnitsShared from '@repo/backend/shared/residentialUnits';
import { Badge, Button, Icon, cn, icons } from '@repo/ui';

import { failureToast, showToast } from '#common/commands/Toasts';
import { OptionSelect } from '#common/components/OptionSelect';
import { InitialsAvatar } from '#common/components/PageParts';
import {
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

export const MembershipListItemMessage = UiSchema.TaggedEnum({
  ClickedResend: {},
  ClickedCopyLink: {},
  PickedOccupancyType: { value: Schema.String },
  ClickedRemove: {},
  SettledAction: {},
});

/** Asks the panel to confirm withdrawing or revoking this Membresía. */
export const MembershipListItemEvents = UiSchema.TaggedEnum({
  RequestedRemoval: { membership: MembershipsShared.MembershipSummary },
});

/** Sends the Invitación again; an expired one gets another 30 days. */
export class ResendInvitation extends Command.Service<ResendInvitation>()(
  'memberships/ResendInvitation',
  { args: { membershipId: MembershipId }, success: MembershipListItemMessage }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* WebSocketClient.WebSocketClient;
      const toaster = yield* Toaster;
      return ({ membershipId }) =>
        Confect.mutation(refs.public.memberships.resendInvitation, {
          membershipId,
        }).pipe(
          Effect.match({
            onFailure: failureToast,
            onSuccess: () => ({
              type: 'success' as const,
              title: 'Solicitud de reenvío registrada.',
            }),
          }),
          Effect.flatMap((toast) => showToast(toaster, toast)),
          Effect.as(MembershipListItemMessage.SettledAction()),
          Effect.uninterruptible,
          Effect.provideService(WebSocketClient.WebSocketClient, client)
        );
    })
  );
}

/** Changes an active Residente's Tipo de ocupación. */
export class UpdateOccupancyType extends Command.Service<UpdateOccupancyType>()(
  'memberships/UpdateOccupancyType',
  {
    args: MembershipsShared.UpdateOccupancyTypeDto.fields,
    success: MembershipListItemMessage,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* WebSocketClient.WebSocketClient;
      const toaster = yield* Toaster;
      return (change) =>
        Confect.mutation(
          refs.public.memberships.updateOccupancyType,
          change
        ).pipe(
          Effect.match({
            onFailure: failureToast,
            onSuccess: () => ({
              type: 'success' as const,
              title: 'Tipo de ocupación actualizado.',
            }),
          }),
          Effect.flatMap((toast) => showToast(toaster, toast)),
          Effect.as(MembershipListItemMessage.SettledAction()),
          Effect.uninterruptible,
          Effect.provideService(WebSocketClient.WebSocketClient, client)
        );
    })
  );
}

/**
 * Copies the app's `/app` link for an Invitación the deployment could not
 * email. The clipboard write starts inside the click, while it still has the
 * user's activation; where the browser refuses it, a toast shows the link
 * to share by hand.
 */
export class CopyAppLink extends Command.Service<CopyAppLink>()(
  'memberships/CopyAppLink',
  { success: MembershipListItemMessage }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const toaster = yield* Toaster;
      return () =>
        Effect.gen(function* () {
          const link = new URL('/app', globalThis.location.origin).href;
          const copied = yield* Effect.tryPromise(() =>
            globalThis.navigator.clipboard.writeText(link)
          ).pipe(
            Effect.as(true),
            Effect.orElseSucceed(() => false)
          );
          yield* showToast(
            toaster,
            copied
              ? {
                  type: 'success',
                  title: 'Enlace de la app copiado.',
                  description:
                    'La persona debe iniciar sesión con el correo invitado y aceptar la Invitación.',
                }
              : {
                  type: 'info',
                  title: 'Comparte este enlace',
                  description: link,
                }
          );
          return MembershipListItemMessage.SettledAction();
        }).pipe(Effect.uninterruptible);
    })
  );
}

/**
 * One row of the Administrador's Membresías list. A Membresía pendiente can be
 * resent or withdrawn, and offers the app link when its email was skipped or
 * failed and it has not expired; an active one can be revoked, except the
 * Administrador's own, and an active Residente's Tipo de ocupación can be
 * changed. A revoked one keeps its name, marked, and offers nothing. While a
 * row's action runs, its controls are disabled.
 */
export const MembershipListItemNoDeps = Html.component({
  name: 'MembershipListItem',
  props: Schema.Struct({
    membership: MembershipsShared.MembershipSummary,
    groupingWord: ResidentialUnitsShared.GroupingWord,
    isOwnMembership: Schema.Boolean,
    now: Schema.Finite,
  }),
  model: Schema.Struct({ busy: Schema.Boolean }),
  message: MembershipListItemMessage,
  events: MembershipListItemEvents,
}).make({
  init: () => ({ busy: false }),
  update: {
    ClickedResend: ($) =>
      $.model.busy
        ? $.model
        : $.evolve({ busy: true }).run(
            ResendInvitation.make({ membershipId: $.props.membership._id })
          ),
    ClickedCopyLink: ($) =>
      $.model.busy ? $.model : $.evolve({ busy: true }).run(CopyAppLink.make()),
    PickedOccupancyType: ($, { value }) => {
      const isOccupancyType = Schema.is(MembershipsShared.OccupancyType)(value);
      const isUnchanged = value === $.props.membership.occupancyType;
      if (!isOccupancyType || isUnchanged || $.model.busy) return $.model;

      return $.evolve({ busy: true }).run(
        UpdateOccupancyType.make({
          membershipId: $.props.membership._id,
          occupancyType: value,
        })
      );
    },
    ClickedRemove: ($) =>
      $.emit(
        MembershipListItemEvents.RequestedRemoval({
          membership: $.props.membership,
        })
      ),
    SettledAction: ($) => $.evolve({ busy: false }),
  },
  view: (h, model) => {
    const { membership, groupingWord, isOwnMembership, now } = h.props;
    const isPending = membership.status === 'pending';
    const isActive = membership.status === 'active';
    const isRevoked = membership.status === 'revoked';
    const isEmailSkippedOrFailed =
      membership.invitationDelivery === 'skipped' ||
      membership.invitationDelivery === 'failed';
    const canCopyLink =
      isPending &&
      !isInvitationExpired(membership, now) &&
      isEmailSkippedOrFailed;
    // The backend refuses it too: an Administrador cannot revoke their own Administrador Membresía.
    const isOwnAdministratorMembership =
      isOwnMembership && membership.role === 'administrator';
    const canRevoke = isActive && !isOwnAdministratorMembership;
    const occupancyType = membership.occupancyType;
    const canEditOccupancyType =
      isActive &&
      membership.role === 'resident' &&
      Predicate.isNotUndefined(occupancyType);
    const showOccupancyType =
      !canEditOccupancyType && Predicate.isNotUndefined(occupancyType);
    const statusVariant = isActive
      ? 'success'
      : isPending
        ? 'warning'
        : 'outline';
    const actionButton = (
      variant: 'outline' | 'ghost',
      message: typeof MembershipListItemMessage.Type
    ) =>
      Button(h, { variant, size: 'sm', disabled: model.busy }).on(
        'click',
        message
      );

    return h.li
      .class(
        cn(
          'flex flex-col gap-3 p-4 md:flex-row md:items-center md:gap-4',
          isRevoked && 'opacity-70'
        )
      )
      .children(
        h.div.class('flex min-w-0 flex-1 items-center gap-3').children(
          InitialsAvatar(h, { initials: initialsOf(membership.name) }),
          h.div.class('flex min-w-0 flex-col gap-0.5').children(
            h.p
              .class('flex flex-wrap items-center gap-x-2 gap-y-1')
              .children(
                h.span
                  .class('truncate font-medium')
                  .children(formatMemberName(membership)),
                isOwnMembership
                  ? Badge(h, { variant: 'outline' }).children('Tú')
                  : null
              ),
            h.p
              .class('truncate text-sm text-muted-foreground')
              .children(membership.email),
            h.p
              .class(
                'flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground'
              )
              .children(
                h.span
                  .class('font-medium text-foreground')
                  .children(formatRole(membership.role)),
                Predicate.isNotNull(membership.apartment)
                  ? h.span.children(
                      formatApartmentLabel(membership.apartment, groupingWord)
                    )
                  : null,
                showOccupancyType && Predicate.isNotUndefined(occupancyType)
                  ? h.span.children(formatOccupancyType(occupancyType))
                  : null
              ),
            isPending
              ? h.p
                  .class(
                    'flex items-center gap-1.5 text-xs text-muted-foreground'
                  )
                  .children(
                    Icon(h, icons.MailQuestion, {
                      class: 'size-3.5 shrink-0',
                    }),
                    formatInvitationDelivery(membership.invitationDelivery)
                  )
              : null
          )
        ),
        isRevoked
          ? null
          : h.div
              .class(
                'flex flex-wrap items-center gap-2 pl-13 md:max-w-1/2 md:justify-end md:pl-0'
              )
              .children(
                Badge(h, { variant: statusVariant }).children(
                  formatMembershipStatus(membership, now)
                ),
                canEditOccupancyType
                  ? OptionSelect(h, {
                      key: 'occupancy',
                      props: {
                        label: `Tipo de ocupación de ${membership.name}`,
                        hideLabel: true,
                        value: occupancyType ?? null,
                        options: OCCUPANCY_TYPE_OPTIONS,
                        disabled: model.busy,
                      },
                      onEmit: {
                        Picked: ({ value }) =>
                          MembershipListItemMessage.PickedOccupancyType({
                            value,
                          }),
                      },
                    })
                  : null,
                canCopyLink
                  ? actionButton(
                      'outline',
                      MembershipListItemMessage.ClickedCopyLink()
                    ).children(Icon(h, icons.Link2), 'Copiar enlace')
                  : null,
                isPending
                  ? actionButton(
                      'outline',
                      MembershipListItemMessage.ClickedResend()
                    ).children(Icon(h, icons.Send), 'Reenviar')
                  : null,
                isPending
                  ? actionButton(
                      'ghost',
                      MembershipListItemMessage.ClickedRemove()
                    ).children(Icon(h, icons.UserX), 'Retirar')
                  : null,
                canRevoke
                  ? actionButton(
                      'ghost',
                      MembershipListItemMessage.ClickedRemove()
                    ).children(Icon(h, icons.UserX), 'Revocar')
                  : null
              )
      );
  },
});

/** A Membresías row with its Commands. */
export const MembershipListItem = MembershipListItemNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      ResendInvitation.layer,
      UpdateOccupancyType.layer,
      CopyAppLink.layer
    )
  )
);
