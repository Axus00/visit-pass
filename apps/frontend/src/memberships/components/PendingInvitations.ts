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
import { Badge, Button, Card, Icon, icons } from '@repo/ui';

import { failureToast, showToast } from '#common/commands/Toasts';
import { minuteClock } from '#common/subscriptions/MinuteClock';
import {
  type PendingInvitation,
  formatRoleWithApartment,
  isInvitationExpired,
} from '#domain/UnitAccess';
import * as Confect from '#session/services/Confect';

const MembershipId = Id('memberships');

export const PendingInvitationsMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Finite },
  ClickedAccept: { membershipId: MembershipId, unitName: Schema.String },
  ClickedReject: { membershipId: MembershipId },
  SettledAnswer: { membershipId: MembershipId },
});

/**
 * Accepts a Membresía pendiente and says so. The toast goes out even when
 * the answer moves the screen on and unmounts this list, as React's did.
 */
export class AcceptInvitation extends Command.Service<AcceptInvitation>()(
  'memberships/AcceptInvitation',
  {
    args: { membershipId: MembershipId, unitName: Schema.String },
    success: PendingInvitationsMessage,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* WebSocketClient.WebSocketClient;
      const toaster = yield* Toaster;
      return ({ membershipId, unitName }) =>
        Confect.mutation(refs.public.memberships.accept, { membershipId }).pipe(
          Effect.match({
            onFailure: failureToast,
            onSuccess: () => ({
              type: 'success' as const,
              title: `Aceptaste la Invitación a ${unitName}.`,
            }),
          }),
          Effect.flatMap((toast) => showToast(toaster, toast)),
          Effect.as(PendingInvitationsMessage.SettledAnswer({ membershipId })),
          Effect.uninterruptible,
          Effect.provideService(WebSocketClient.WebSocketClient, client)
        );
    })
  );
}

/** "No soy yo": rejects the Membresía pendiente for good. */
export class RejectInvitation extends Command.Service<RejectInvitation>()(
  'memberships/RejectInvitation',
  {
    args: { membershipId: MembershipId },
    success: PendingInvitationsMessage,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* WebSocketClient.WebSocketClient;
      const toaster = yield* Toaster;
      return ({ membershipId }) =>
        Confect.mutation(refs.public.memberships.reject, { membershipId }).pipe(
          Effect.match({
            onFailure: failureToast,
            onSuccess: () => ({
              type: 'success' as const,
              title: 'Rechazaste la Invitación.',
            }),
          }),
          Effect.flatMap((toast) => showToast(toaster, toast)),
          Effect.as(PendingInvitationsMessage.SettledAnswer({ membershipId })),
          Effect.uninterruptible,
          Effect.provideService(WebSocketClient.WebSocketClient, client)
        );
    })
  );
}

const invitationCard = (
  h: Html.H<typeof PendingInvitationsMessage.Type>,
  invitation: PendingInvitation,
  options: { readonly now: number; readonly isAnswering: boolean }
) => {
  const isExpired = isInvitationExpired(invitation, options.now);
  const { residentialUnit } = invitation;

  return Card(h, {
    class: 'flex-col gap-4 p-5 sm:flex-row sm:items-center',
  })
    .key(invitation._id)
    .children(
      h.div
        .class('flex min-w-0 flex-1 items-start gap-4')
        .children(
          h.span
            .class(
              'grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-primary'
            )
            .children(Icon(h, icons.MailOpen, { class: 'size-6' })),
          h.div
            .class('flex min-w-0 flex-col gap-1')
            .children(
              isExpired
                ? Badge(h, { variant: 'outline' }).children('Caducada')
                : h.p
                    .class(
                      'text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase'
                    )
                    .children('Invitación pendiente'),
              h.h2
                .class('text-base font-semibold wrap-anywhere')
                .children(
                  `Te invitaron a ${residentialUnit.name} como ${formatRoleWithApartment(
                    invitation,
                    residentialUnit.groupingWord
                  )}`
                ),
              isExpired
                ? h.p
                    .class('text-sm text-muted-foreground')
                    .children(
                      'Pide a la administración de la unidad que reenvíe esta Invitación.'
                    )
                : null
            )
        ),
      h.div.class('flex flex-wrap justify-end gap-2').children(
        Button(h, { variant: 'outline', disabled: options.isAnswering })
          .on(
            'click',
            PendingInvitationsMessage.ClickedReject({
              membershipId: invitation._id,
            })
          )
          .children(Icon(h, icons.X), 'No soy yo'),
        isExpired
          ? null
          : Button(h, { disabled: options.isAnswering })
              .on(
                'click',
                PendingInvitationsMessage.ClickedAccept({
                  membershipId: invitation._id,
                  unitName: residentialUnit.name,
                })
              )
              .children(Icon(h, icons.Check), 'Aceptar')
      )
    );
};

/**
 * The Membresías pendientes the signed-in Usuario still has to answer, from
 * `myAccess`: Aceptar, or "No soy yo". An Invitación past its date reads as
 * "Caducada" and offers only "No soy yo"; the screen re-reads the clock every
 * minute, so one that expires while it is open changes too. While one
 * Invitación is being answered, both of its buttons are disabled.
 */
export const PendingInvitationsNoDeps = Html.component({
  name: 'PendingInvitations',
  props: Schema.Struct({
    invitations: Schema.Array(MembershipsShared.PendingInvitation),
  }),
  model: Schema.Struct({
    now: Schema.NullOr(Schema.Finite),
    answering: Schema.Array(MembershipId),
  }),
  message: PendingInvitationsMessage,
}).make({
  init: () => ({ now: null, answering: [] }),
  update: {
    TickedClock: ($, { now }) => $.evolve({ now }),
    ClickedAccept: ($, { membershipId, unitName }) =>
      $.model.answering.includes(membershipId)
        ? $.model
        : $.evolve({
            answering: (answering) => [...answering, membershipId],
          }).run(AcceptInvitation.make({ membershipId, unitName })),
    ClickedReject: ($, { membershipId }) =>
      $.model.answering.includes(membershipId)
        ? $.model
        : $.evolve({
            answering: (answering) => [...answering, membershipId],
          }).run(RejectInvitation.make({ membershipId })),
    SettledAnswer: ($, { membershipId }) =>
      $.evolve({
        answering: (answering) =>
          answering.filter((answered) => answered !== membershipId),
      }),
  },
  subscriptions: () => [
    minuteClock((now) => PendingInvitationsMessage.TickedClock({ now })),
  ],
  view: (h, model) => {
    const { now } = model;

    return h.section
      .class('flex flex-col gap-3')
      .attr('aria-label', 'Invitaciones')
      .children(
        Predicate.isNull(now)
          ? []
          : h.props.invitations.map((invitation) =>
              invitationCard(h, invitation, {
                now,
                isAnswering: model.answering.includes(invitation._id),
              })
            )
      );
  },
});

/** `PendingInvitations` with its Commands, for the access screens. */
export const PendingInvitations = PendingInvitationsNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(AcceptInvitation.layer, RejectInvitation.layer)
  )
);
