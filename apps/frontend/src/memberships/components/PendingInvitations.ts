import { Layer, Predicate, Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';

import { Id } from '@repo/backend/id';
import refs from '@repo/backend/refs';
import * as MembershipsShared from '@repo/backend/shared/memberships';
import { Badge, Button, Card, Icon, icons, tw } from '@repo/ui';

import { toastedMutation } from '#common/commands/Toasts';
import { minuteClock } from '#common/subscriptions/MinuteClock';
import {
  formatRoleWithApartment,
  isInvitationExpired,
} from '#domain/UnitAccess';
import * as Confect from '#session/services/Confect';

const MembershipId = Id('memberships');

export const PendingInvitationsMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Finite },
  Answered: {
    membershipId: MembershipId,
    acceptedUnit: Schema.NullOr(Schema.String),
  },
  SettledAnswer: { membershipId: MembershipId },
});

/** Accepts a Membresía pendiente and toasts the outcome. */
export class AcceptInvitation extends Command.Service<AcceptInvitation>()(
  'memberships/AcceptInvitation',
  {
    args: { membershipId: MembershipId, unitName: Schema.String },
    success: Schema.Boolean,
  }
) {
  static readonly layer = this.toLayer(
    toastedMutation(
      ({ membershipId }) =>
        Confect.mutation(refs.public.memberships.accept, { membershipId }),
      ({ unitName }) => `Aceptaste la Invitación a ${unitName}.`
    )
  );
}

/** Rejects a Membresía pendiente ("No soy yo") and toasts the outcome. */
export class RejectInvitation extends Command.Service<RejectInvitation>()(
  'memberships/RejectInvitation',
  { args: { membershipId: MembershipId }, success: Schema.Boolean }
) {
  static readonly layer = this.toLayer(
    toastedMutation(
      (args) => Confect.mutation(refs.public.memberships.reject, args),
      'Rechazaste la Invitación.'
    )
  );
}

/** Pending invitations the signed-in Usuario can accept or reject. */
export const PendingInvitationsNoDeps = Html.component({
  name: 'PendingInvitations',
  props: Schema.Struct({
    invitations: Schema.Array(MembershipsShared.PendingInvitation),
  }),
  model: Schema.Struct({
    now: Schema.NullOr(Schema.Finite),
    pending: Schema.Array(MembershipId),
  }),
  message: PendingInvitationsMessage,
}).make({
  init: () => ({ now: null, pending: [] }),
  update: {
    TickedClock: ($, { now }) => $.evolve({ now }),
    Answered: ($, { membershipId, acceptedUnit }) => {
      if ($.model.pending.includes(membershipId)) return $.model;
      const command = Predicate.isNull(acceptedUnit)
        ? RejectInvitation.make({ membershipId })
        : AcceptInvitation.make({ membershipId, unitName: acceptedUnit });
      return $.evolve({ pending: [...$.model.pending, membershipId] }).run(
        Command.as(
          command,
          PendingInvitationsMessage.SettledAnswer({ membershipId })
        )
      );
    },
    SettledAnswer: ($, { membershipId }) =>
      $.evolve({ pending: (ids) => ids.filter((id) => id !== membershipId) }),
  },
  subscriptions: () => [
    minuteClock((now) => PendingInvitationsMessage.TickedClock({ now })),
  ],
  view: (h, { now, pending }) => {
    const invitations = Predicate.isNull(now) ? [] : h.props.invitations;
    const cards = invitations.map((invitation) => {
      const isExpired = isInvitationExpired(invitation, now ?? 0);
      const { _id: membershipId, residentialUnit } = invitation;
      const isAnswering = pending.includes(membershipId);
      const roleSummary = formatRoleWithApartment(
        invitation,
        residentialUnit.groupingWord
      );

      return Card(h, {
        class: tw`flex-col gap-4 p-5 sm:flex-row sm:items-center`,
      })
        .key(membershipId)
        .children(
          h
            .div(
              h
                .span(Icon(h, icons.MailOpen, { class: tw`size-6` }))
                .class(
                  'grid size-12 shrink-0 place-items-center rounded-xl bg-secondary text-primary'
                ),
              h
                .div(
                  isExpired
                    ? Badge(h, { variant: 'outline' }).children('Caducada')
                    : h
                        .p('Invitación pendiente')
                        .class(
                          'text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase'
                        ),
                  h
                    .h2(
                      `Te invitaron a ${residentialUnit.name} como ${roleSummary}`
                    )
                    .class('text-base font-semibold wrap-anywhere'),
                  isExpired &&
                    h
                      .p(
                        'Pide a la administración de la unidad que reenvíe esta Invitación.'
                      )
                      .class('text-sm text-muted-foreground')
                )
                .class('flex min-w-0 flex-col gap-1')
            )
            .class('flex min-w-0 flex-1 items-start gap-4'),
          h
            .div(
              Button(h, { variant: 'outline', disabled: isAnswering })
                .on(
                  'click',
                  PendingInvitationsMessage.Answered({
                    membershipId,
                    acceptedUnit: null,
                  })
                )
                .children(Icon(h, icons.X), 'No soy yo'),
              !isExpired &&
                Button(h, { disabled: isAnswering })
                  .on(
                    'click',
                    PendingInvitationsMessage.Answered({
                      membershipId,
                      acceptedUnit: residentialUnit.name,
                    })
                  )
                  .children(Icon(h, icons.Check), 'Aceptar')
            )
            .class('flex flex-wrap justify-end gap-2')
        );
    });

    return h
      .section(cards)
      .class('flex flex-col gap-3')
      .attr('aria-label', 'Invitaciones');
  },
});

/** `PendingInvitations` wired with its Commands. */
export const PendingInvitations = PendingInvitationsNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(AcceptInvitation.layer, RejectInvitation.layer)
  )
);
