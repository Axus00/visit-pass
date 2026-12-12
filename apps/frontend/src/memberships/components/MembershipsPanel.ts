import { WebSocketClient } from '@confect/js';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { Tabs, Toaster } from 'effect/ui/kit';

import { Id } from '@repo/backend/id';
import refs from '@repo/backend/refs';
import * as MembershipsShared from '@repo/backend/shared/memberships';
import * as ResidentialUnitsShared from '@repo/backend/shared/residentialUnits';
import { Button, Card, Icon, Skeleton, cn, icons, tabsClasses } from '@repo/ui';

import { ApartmentList } from '#apartments/queries/ApartmentList';
import { failureToast, showToast } from '#common/commands/Toasts';
import { FormDialog } from '#common/components/FormDialog';
import { OptionSelect } from '#common/components/OptionSelect';
import { EmptyState, PageHeader } from '#common/components/PageParts';
import { minuteClock } from '#common/subscriptions/MinuteClock';
import {
  type MembershipSummary,
  formatUnitAccessError,
} from '#domain/UnitAccess';
import { MembershipList } from '#memberships/queries/MembershipList';
import * as Confect from '#session/services/Confect';

import { InviteMembershipDialog } from './InviteMembership.ts';
import { MembershipListItem } from './MembershipListItem.ts';

const MembershipId = Id('memberships');

const RoleTab = Schema.Literals([
  'all',
  'resident',
  'gatekeeper',
  'administrator',
]);
type RoleTab = typeof RoleTab.Type;

const StatusFilter = Schema.Literals([
  'all',
  'active',
  'pending',
  'expired',
  'revoked',
  'rejected',
  'withdrawn',
]);
type StatusFilter = typeof StatusFilter.Type;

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

const isRoleTab = Schema.is(RoleTab);
const isStatusFilter = Schema.is(StatusFilter);

export const MembershipsPanelMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Finite },
  SelectedRoleTab: { value: Schema.String },
  PickedStatus: { value: Schema.String },
  ClickedClearFilters: {},
  ClickedInvitePerson: {},
  ClosedInviteDialog: {},
  RequestedRemoval: { membership: MembershipsShared.MembershipSummary },
  RequestedCloseRemoval: {},
  SubmittedRemoval: {},
  SettledRemoval: { removed: Schema.Boolean },
});

/**
 * Withdraws a Membresía pendiente's Invitación or revokes an active
 * Membresía, and toasts the outcome.
 */
export class RemoveMembership extends Command.Service<RemoveMembership>()(
  'memberships/RemoveMembership',
  {
    args: { membershipId: MembershipId, withdrawal: Schema.Boolean },
    success: MembershipsPanelMessage,
  }
) {
  static readonly layer = this.toLayer(
    Effect.gen(function* () {
      const client = yield* WebSocketClient.WebSocketClient;
      const toaster = yield* Toaster;
      return ({ membershipId, withdrawal }) =>
        Confect.mutation(
          withdrawal
            ? refs.public.memberships.withdrawInvitation
            : refs.public.memberships.revoke,
          { membershipId }
        ).pipe(
          Effect.matchEffect({
            onFailure: (error) =>
              Effect.as(
                showToast(toaster, failureToast(error)),
                MembershipsPanelMessage.SettledRemoval({ removed: false })
              ),
            onSuccess: () =>
              Effect.as(
                showToast(toaster, {
                  type: 'success',
                  title: withdrawal
                    ? 'Invitación retirada.'
                    : 'Membresía revocada.',
                }),
                MembershipsPanelMessage.SettledRemoval({ removed: true })
              ),
          }),
          Effect.uninterruptible,
          Effect.provideService(WebSocketClient.WebSocketClient, client)
        );
    })
  );
}

/**
 * The Administrador's view of every Membresía in the active Unidad
 * residencial: the React `MembershipsPanel`. The Rol tabs and the Estado
 * select filter the list together, with Caducadas told apart from
 * Pendientes by the clock, and revoked Membresías last. "Invitar persona"
 * opens the invite dialog. Retirar and Revocar ask first; while the removal
 * runs, the dialog's buttons are disabled and Ctrl+Enter does nothing. The
 * signed-in Administrador's `ownMembershipIds` show "Tú" and offer no
 * Revocar on their Administrador Membresía.
 */
export const MembershipsPanelNoDeps = Html.component({
  name: 'MembershipsPanel',
  props: Schema.Struct({
    groupingWord: ResidentialUnitsShared.GroupingWord,
    ownMembershipIds: Schema.Array(MembershipId),
    mobile: Schema.Boolean,
  }),
  model: Schema.Struct({
    now: Schema.NullOr(Schema.Finite),
    roleTab: RoleTab,
    status: StatusFilter,
    inviteOpen: Schema.Boolean,
    removal: Schema.NullOr(MembershipsShared.MembershipSummary),
    removing: Schema.Boolean,
  }),
  message: MembershipsPanelMessage,
  queries: {
    memberships: { query: MembershipList, args: () => ({}) },
    apartments: {
      query: ApartmentList,
      args: ({ model }) => (model.inviteOpen ? {} : undefined),
    },
  },
}).make({
  init: () => ({
    now: null,
    roleTab: 'all',
    status: 'all',
    inviteOpen: false,
    removal: null,
    removing: false,
  }),
  update: {
    TickedClock: ($, { now }) => $.evolve({ now }),
    SelectedRoleTab: ($, { value }) =>
      isRoleTab(value) ? $.evolve({ roleTab: value }) : $.model,
    PickedStatus: ($, { value }) =>
      isStatusFilter(value) ? $.evolve({ status: value }) : $.model,
    ClickedClearFilters: ($) => $.evolve({ roleTab: 'all', status: 'all' }),
    ClickedInvitePerson: ($) => $.evolve({ inviteOpen: true }),
    ClosedInviteDialog: ($) => $.evolve({ inviteOpen: false }),
    RequestedRemoval: ($, { membership }) => $.evolve({ removal: membership }),
    RequestedCloseRemoval: ($) => $.evolve({ removal: null }),
    SubmittedRemoval: ($) => {
      const removal = $.model.removal;
      // Ctrl/Cmd+Enter reaches here even while the submit button is disabled.
      if ($.model.removing || Predicate.isNull(removal)) return $.model;

      return $.evolve({ removing: true }).run(
        RemoveMembership.make({
          membershipId: removal._id,
          withdrawal: removal.status === 'pending',
        })
      );
    },
    SettledRemoval: ($, { removed }) =>
      removed
        ? $.evolve({ removing: false, removal: null })
        : $.evolve({ removing: false }),
  },
  subscriptions: () => [
    minuteClock((now) => MembershipsPanelMessage.TickedClock({ now })),
  ],
  view: (h, model) => {
    const { groupingWord, ownMembershipIds, mobile } = h.props;
    const { memberships, apartments } = h.queries;
    const { removal } = model;
    const isWithdrawal = removal?.status === 'pending';

    const list = (() => {
      const isTypedFailure =
        AsyncResult.isSuccess(memberships) &&
        Result.isFailure(memberships.value);
      if (isTypedFailure)
        return h.p
          .class('text-sm text-destructive')
          .attr('role', 'alert')
          .children(formatUnitAccessError(memberships.value.failure));

      const now = model.now;
      const isLoaded =
        AsyncResult.isSuccess(memberships) &&
        Result.isSuccess(memberships.value) &&
        Predicate.isNotNull(now);
      if (!isLoaded)
        return Card(h, { class: 'gap-2 p-4' }).children(
          Skeleton(h, { class: 'h-14' }),
          Skeleton(h, { class: 'h-14' }),
          Skeleton(h, { class: 'h-14' })
        );

      const filtered = memberships.value.success
        .filter((member: MembershipSummary) => {
          const matchesRole =
            model.roleTab === 'all' || member.role === model.roleTab;
          const isExpired =
            member.status === 'pending' &&
            MembershipsShared.isInvitationExpired(member, now);
          const matchesStatus =
            model.status === 'all' ||
            (isExpired ? 'expired' : member.status) === model.status;

          return matchesRole && matchesStatus;
        })
        .sort((left, right) => {
          const revokedOrder =
            Number(left.status === 'revoked') -
            Number(right.status === 'revoked');
          return revokedOrder || right.invitedAt - left.invitedAt;
        });

      if (filtered.length === 0)
        return EmptyState(h, {
          icon: icons.Users,
          title: 'No hay Membresías con estos filtros',
          description: 'Cambia el Rol o el estado para ver otras Membresías.',
          action: [
            Button(h, { variant: 'outline' })
              .on('click', MembershipsPanelMessage.ClickedClearFilters())
              .children('Limpiar filtros'),
          ],
        });

      return Card(h, { class: 'gap-0 py-0' }).children(
        h.ul.class('flex flex-col divide-y').children(
          filtered.map((membership: MembershipSummary) =>
            MembershipListItem(h, {
              key: membership._id,
              props: {
                membership,
                groupingWord,
                isOwnMembership: ownMembershipIds.includes(membership._id),
                now,
              },
              onEmit: {
                RequestedRemoval: ({ membership: requested }) =>
                  MembershipsPanelMessage.RequestedRemoval({
                    membership: requested,
                  }),
              },
            })
          )
        )
      );
    })();

    const roleTabs = Tabs(h, {
      key: 'role-tabs',
      props: {
        value: model.roleTab,
        tabs: ROLE_TABS.map(({ value }) => ({ value })),
      },
      onEmit: {
        Selected: ({ value }) =>
          MembershipsPanelMessage.SelectedRoleTab({ value }),
      },
      view: (tabs) =>
        tabs
          .root(
            h.div
              .attrs({ 'data-slot': 'tabs', 'data-orientation': 'horizontal' })
              .class(tabsClasses.root)
          )
          .children(
            tabs
              .list(
                h.div
                  .attrs({
                    'data-slot': 'tabs-list',
                    'data-variant': 'default',
                    'aria-label': 'Filtrar por Rol',
                  })
                  .class(cn(tabsClasses.list, tabsClasses.listDefault))
              )
              .children(
                ROLE_TABS.map(({ value, label }) =>
                  tabs
                    .tab({
                      element: h.button
                        .attr('data-slot', 'tabs-trigger')
                        .class(tabsClasses.tab),
                      value,
                    })
                    .children(label)
                )
              )
          ),
    });

    const apartmentRows =
      AsyncResult.isSuccess(apartments) && Result.isSuccess(apartments.value)
        ? apartments.value.success
        : [];

    return h.div.class('flex min-w-0 flex-col gap-6').children(
      PageHeader(h, {
        eyebrow: 'Personas',
        title: 'Membresías',
        description: [
          'Residentes, Porteros y Administradores de la unidad. La Membresía se activa cuando la persona acepta la Invitación.',
        ],
        actions: [
          Button(h)
            .on('click', MembershipsPanelMessage.ClickedInvitePerson())
            .children(Icon(h, icons.UserPlus), 'Invitar persona'),
        ],
      }),
      h.div
        .class(
          'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'
        )
        .children(
          h.div
            .class('-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0')
            .children(roleTabs),
          h.div.class('shrink-0 sm:w-52').children(
            OptionSelect(h, {
              key: 'status',
              props: {
                label: 'Estado',
                hideLabel: true,
                value: model.status,
                options: STATUS_OPTIONS,
              },
              onEmit: {
                Picked: ({ value }) =>
                  MembershipsPanelMessage.PickedStatus({ value }),
              },
            })
          )
        ),
      list,
      // Always drawn, as React's was, so closing plays the dialog's exit.
      InviteMembershipDialog(h, {
        key: 'invite',
        props: {
          open: model.inviteOpen,
          apartments: apartmentRows,
          groupingWord,
          mobile,
        },
        onEmit: {
          Closed: () => MembershipsPanelMessage.ClosedInviteDialog(),
        },
      }),
      FormDialog(h, {
        key: 'removal',
        open: Predicate.isNotNull(removal),
        mobile,
        title: isWithdrawal ? 'Retirar Invitación' : 'Revocar Membresía',
        description: isWithdrawal
          ? `Si retiras la Invitación, ${removal.email} ya no podrá aceptarla.`
          : `La Membresía de ${removal?.name ?? ''} se revoca de inmediato y no se puede deshacer. Volver a invitar a la persona crea una Membresía nueva.`,
        onClose: MembershipsPanelMessage.RequestedCloseRemoval(),
        onSubmit: MembershipsPanelMessage.SubmittedRemoval(),
        body: [],
        actions: [
          Button(h, { variant: 'outline', disabled: model.removing })
            .on('click', MembershipsPanelMessage.RequestedCloseRemoval())
            .children('Cancelar'),
          Button(h, {
            type: 'submit',
            variant: 'destructive',
            disabled: model.removing,
          }).children(isWithdrawal ? 'Retirar' : 'Revocar'),
        ],
      })
    );
  },
});

/** The Membresías section with its queries and Commands. */
export const MembershipsPanel = MembershipsPanelNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      RemoveMembership.layer,
      MembershipList.layer,
      ApartmentList.layer
    )
  )
);
