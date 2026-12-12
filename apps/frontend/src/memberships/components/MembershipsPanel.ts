import { Layer, Predicate, Schema } from 'effect';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';
import { makeTabs } from 'effect/ui/kit';

import { Id } from '@repo/backend/id';
import refs from '@repo/backend/refs';
import * as MembershipsShared from '@repo/backend/shared/memberships';
import * as ResidentialUnitsShared from '@repo/backend/shared/residentialUnits';
import {
  Button,
  Card,
  Icon,
  Skeleton,
  cn,
  icons,
  tabsClasses,
  tw,
} from '@repo/ui';

import { ApartmentList } from '#apartments/queries/ApartmentList';
import { toastedMutation } from '#common/commands/Toasts';
import { FormDialog } from '#common/components/FormDialog';
import { OptionSelect } from '#common/components/OptionSelect';
import { EmptyState, PageHeader } from '#common/components/PageParts';
import { minuteClock } from '#common/subscriptions/MinuteClock';
import { formatUnitAccessError } from '#domain/UnitAccess';
import { MembershipList } from '#memberships/queries/MembershipList';
import * as Confect from '#session/services/Confect';

import { InviteMembershipDialog } from './InviteMembership.ts';
import {
  CopyAppLink,
  MembershipAction,
  MembershipListItem,
  ResendInvitation,
  UpdateOccupancyType,
} from './MembershipListItem.ts';

const MembershipId = Id('memberships');
const RoleTab = Schema.Literals(['all', ...MembershipsShared.ROLES]);
const StatusFilter = Schema.Literals([
  'all',
  'expired',
  ...MembershipsShared.MembershipStatus.literals,
]);
const RoleTabs = makeTabs({ value: RoleTab });
const isStatusFilter = Schema.is(StatusFilter);

const ROLE_TABS = [
  { value: 'all', label: 'Todas' },
  { value: 'resident', label: 'Residentes' },
  { value: 'gatekeeper', label: 'Porteros' },
  { value: 'administrator', label: 'Administradores' },
] as const;

const STATUS_OPTIONS = [
  { value: 'all', label: 'Todos los estados' },
  { value: 'active', label: 'Activas' },
  { value: 'pending', label: 'Pendientes' },
  { value: 'expired', label: 'Caducadas' },
  { value: 'revoked', label: 'Revocadas' },
  { value: 'rejected', label: 'Rechazadas' },
  { value: 'withdrawn', label: 'Retiradas' },
] as const;

export const MembershipsPanelMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Finite },
  SelectedRoleTab: { roleTab: RoleTab },
  PickedStatus: { status: StatusFilter },
  ClickedClearFilters: {},
  ToggledInviteDialog: { open: Schema.Boolean },
  RequestedAction: {
    membershipId: MembershipId,
    action: MembershipAction,
  },
  RequestedRemoval: { membership: MembershipsShared.MembershipSummary },
  RequestedCloseRemoval: {},
  SubmittedRemoval: {},
  SettledRemoval: { removed: Schema.Boolean },
});

/** Withdraws a pending Invitación or revokes an active Membresía and toasts the outcome. */
export class RemoveMembership extends Command.Service<RemoveMembership>()(
  'memberships/RemoveMembership',
  {
    args: { membershipId: MembershipId, withdrawal: Schema.Boolean },
    success: Schema.Boolean,
  }
) {
  static readonly layer = this.toLayer(
    toastedMutation(
      ({ membershipId, withdrawal }) =>
        Confect.mutation(
          withdrawal
            ? refs.public.memberships.withdrawInvitation
            : refs.public.memberships.revoke,
          { membershipId }
        ),
      ({ withdrawal }) =>
        withdrawal ? 'Invitación retirada.' : 'Membresía revocada.'
    )
  );
}

/** The Administrador's Membresías section with role/status filters, invite and removal dialogs. */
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
    SelectedRoleTab: ($, { roleTab }) => $.evolve({ roleTab }),
    PickedStatus: ($, { status }) => $.evolve({ status }),
    ClickedClearFilters: ($) => $.evolve({ roleTab: 'all', status: 'all' }),
    ToggledInviteDialog: ($, { open }) => $.evolve({ inviteOpen: open }),
    RequestedAction: ($, { membershipId, action }) => {
      const command = MembershipAction.match(action, {
        ClickedResend: () => ResendInvitation.make({ membershipId }),
        ClickedCopy: () => CopyAppLink.make({ membershipId }),
        PickedOccupancy: ({ occupancyType }) =>
          UpdateOccupancyType.make({ membershipId, occupancyType }),
      });
      return $.run(command);
    },
    RequestedRemoval: ($, { membership }) => $.evolve({ removal: membership }),
    RequestedCloseRemoval: ($) => $.evolve({ removal: null }),
    SubmittedRemoval: ($) => {
      const { removal, removing } = $.model;
      // Ctrl/Cmd+Enter still fires while the submit button is disabled.
      const cannotRemove = removing || Predicate.isNull(removal);
      if (cannotRemove) return $.model;

      return $.evolve({ removing: true }).run(
        RemoveMembership.make({
          membershipId: removal._id,
          withdrawal: removal.status === 'pending',
        }).pipe(
          Command.map((removed) =>
            MembershipsPanelMessage.SettledRemoval({ removed })
          )
        )
      );
    },
    SettledRemoval: ($, { removed }) =>
      $.evolve({ removing: false, ...(removed ? { removal: null } : {}) }),
  },
  subscriptions: () => [
    minuteClock((now) => MembershipsPanelMessage.TickedClock({ now })),
  ],
  view: (h, model) => {
    const { groupingWord, ownMembershipIds, mobile } = h.props;
    const memberships = Confect.currentResult(h.queries.memberships);
    const apartments = Confect.currentResult(h.queries.apartments);
    const { removal } = model;
    const isWithdrawal = removal?.status === 'pending';

    const list = (() => {
      const loading = Card(h, { class: tw`gap-2 p-4` }).children(
        Array.from({ length: 3 }, () => Skeleton(h, { class: tw`h-14` }))
      );
      if (Predicate.isNull(memberships)) return loading;
      if (memberships._tag === 'Failure')
        return h
          .p(formatUnitAccessError(memberships.failure))
          .class('text-sm text-destructive')
          .attr('role', 'alert');

      const { now } = model;
      if (Predicate.isNull(now)) return loading;

      const filtered = memberships.success
        .filter((member) => {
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
        .sort(
          (left, right) =>
            Number(left.status === 'revoked') -
              Number(right.status === 'revoked') ||
            right.invitedAt - left.invitedAt
        );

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

      const items = filtered.map((membership) => {
        const membershipId = membership._id;
        return MembershipListItem(h, {
          membership,
          groupingWord,
          isOwnMembership: ownMembershipIds.includes(membershipId),
          now,
          busy:
            h.isRunning(ResendInvitation, { membershipId }) ||
            h.isRunning(UpdateOccupancyType, { membershipId }) ||
            h.isRunning(CopyAppLink, { membershipId }),
          onAction: (action) =>
            MembershipsPanelMessage.RequestedAction({ membershipId, action }),
          onRemove: MembershipsPanelMessage.RequestedRemoval({ membership }),
        });
      });

      return Card(h, { class: tw`gap-0 py-0` }).children(
        h.ul(items).class('flex flex-col divide-y')
      );
    })();

    const roleTabs = RoleTabs(h, {
      key: 'role-tabs',
      props: { value: model.roleTab, tabs: ROLE_TABS },
      onEmit: ({ value }) =>
        MembershipsPanelMessage.SelectedRoleTab({ roleTab: value }),
      view: (tabs) =>
        tabs
          .root(h.div.attr('data-slot', 'tabs').class(tabsClasses.root))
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
      apartments?._tag === 'Success' ? apartments.success : [];

    return h
      .div(
        PageHeader(h, {
          eyebrow: 'Personas',
          title: 'Membresías',
          description: [
            'Residentes, Porteros y Administradores de la unidad. La Membresía se activa cuando la persona acepta la Invitación.',
          ],
          actions: [
            Button(h)
              .on(
                'click',
                MembershipsPanelMessage.ToggledInviteDialog({ open: true })
              )
              .children(Icon(h, icons.UserPlus), 'Invitar persona'),
          ],
        }),
        h
          .div(
            h.div(roleTabs).class('-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0'),
            h
              .div(
                OptionSelect(h, {
                  key: 'status',
                  props: {
                    label: 'Estado',
                    hideLabel: true,
                    value: model.status,
                    options: STATUS_OPTIONS,
                  },
                  onEmit: ({ value }) =>
                    isStatusFilter(value)
                      ? MembershipsPanelMessage.PickedStatus({ status: value })
                      : undefined,
                })
              )
              .class('shrink-0 sm:w-52')
          )
          .class(
            'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'
          ),
        list,
        InviteMembershipDialog(h, {
          key: 'invite',
          props: {
            open: model.inviteOpen,
            apartments: apartmentRows,
            groupingWord,
            mobile,
          },
          onEmit: () =>
            MembershipsPanelMessage.ToggledInviteDialog({ open: false }),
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
          pending: model.removing,
          destructive: true,
          submitLabel: isWithdrawal ? 'Retirar' : 'Revocar',
        })
      )
      .class('flex min-w-0 flex-col gap-6');
  },
});

/** The Membresías section wired with its queries and Commands. */
export const MembershipsPanel = MembershipsPanelNoDeps.pipe(
  Component.provide(
    Layer.mergeAll(
      RemoveMembership.layer,
      ResendInvitation.layer,
      UpdateOccupancyType.layer,
      CopyAppLink.layer,
      MembershipList.layer,
      ApartmentList.layer
    )
  )
);
