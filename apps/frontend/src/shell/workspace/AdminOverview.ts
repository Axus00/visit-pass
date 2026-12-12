import { Predicate, Schema } from 'effect';
import { Component, UiSchema } from 'effect/ui';
import { Html } from 'effect/ui/html';

import * as MembershipsShared from '@repo/backend/shared/memberships';
import * as ResidentialUnitsShared from '@repo/backend/shared/residentialUnits';
import {
  Badge,
  Button,
  Card,
  CardAction,
  CardHeader,
  CardTitle,
  Icon,
  Skeleton,
  cn,
  icons,
  tw,
} from '@repo/ui';

import { ApartmentList } from '#apartments/queries/ApartmentList';
import {
  EmptyState,
  InitialsAvatar,
  PageHeader,
  StatCard,
} from '#common/components/PageParts';
import { minuteClock } from '#common/subscriptions/MinuteClock';
import {
  formatApartmentLabel,
  formatRoleWithApartment,
  formatUnitAccessError,
  initialsOf,
} from '#domain/UnitAccess';
import { MembershipList } from '#memberships/queries/MembershipList';
import { currentResult } from '#session/services/Confect';

import {
  ApartmentFormDialogFeature,
  InviteMembershipDialogFeature,
} from './WorkspaceFeatures.ts';

export const OverviewTarget = Schema.Literals(['memberships', 'apartments']);
export type OverviewTarget = typeof OverviewTarget.Type;

export const AdminOverviewEvents = UiSchema.TaggedEnum({
  Navigated: { section: OverviewTarget },
});

const OverviewDialog = Schema.Literals(['invite', 'apartment']);

export const AdminOverviewMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Finite },
  OpenedDialog: { dialog: OverviewDialog },
  ClosedDialog: {},
  ClickedSeeAll: { section: OverviewTarget },
});

const RECENT_LIMIT = 5;

/** Inicio dashboard: summary counts, recent Membresías and Apartamentos, and quick-action dialogs. */
export const AdminOverviewNoDeps = Html.component({
  name: 'AdminOverview',
  props: Schema.Struct({
    name: Schema.String,
    groupingWord: ResidentialUnitsShared.GroupingWord,
    mobile: Schema.Boolean,
  }),
  model: Schema.Struct({
    now: Schema.NullOr(Schema.Finite),
    dialog: Schema.NullOr(OverviewDialog),
  }),
  message: AdminOverviewMessage,
  events: AdminOverviewEvents,
  queries: {
    memberships: { query: MembershipList, args: () => ({}) },
    apartments: { query: ApartmentList, args: () => ({}) },
  },
}).make({
  init: () => ({ now: null, dialog: null }),
  update: {
    TickedClock: ($, { now }) => $.evolve({ now }),
    OpenedDialog: ($, { dialog }) => $.evolve({ dialog }),
    ClosedDialog: ($) => $.evolve({ dialog: null }),
    ClickedSeeAll: ($, { section }) =>
      $.emit(AdminOverviewEvents.Navigated({ section })),
  },
  subscriptions: () => [
    minuteClock((now) => AdminOverviewMessage.TickedClock({ now })),
  ],
  view: (h, model) => {
    const memberships = currentResult(h.queries.memberships);
    const apartments = currentResult(h.queries.apartments);
    const { name, groupingWord, mobile } = h.props;
    const failed = [memberships, apartments].find(
      (result) => result?._tag === 'Failure'
    );
    if (Predicate.isNotUndefined(failed))
      return h
        .p(formatUnitAccessError(failed.failure))
        .attr('role', 'alert')
        .class('text-destructive');
    const { now } = model;
    const ready =
      memberships?._tag === 'Success' &&
      apartments?._tag === 'Success' &&
      Predicate.isNotNull(now);
    if (!ready) return Skeleton(h, { class: tw`h-56 w-full` });

    const membershipRows = memberships.success;
    const apartmentRows = apartments.success;
    const active = membershipRows.filter((m) => m.status === 'active');
    const pending = membershipRows.filter(
      (m) =>
        m.status === 'pending' && !MembershipsShared.isInvitationExpired(m, now)
    );
    const available = apartmentRows.filter((a) =>
      Predicate.isUndefined(a.deactivatedAt)
    );
    const recent = [...active, ...pending]
      .sort((a, b) => b.invitedAt - a.invitedAt)
      .slice(0, RECENT_LIMIT);

    const closed = { Closed: () => AdminOverviewMessage.ClosedDialog() };
    const recentList = h.ul.class('divide-y').children(
      recent.map((member) =>
        h.li
          .key(member._id)
          .class('flex items-center gap-3 px-4 py-4 sm:px-6')
          .children(
            InitialsAvatar(h, { initials: initialsOf(member.name) }),
            h.div
              .class('min-w-0 flex-1')
              .children(
                h.p.class('truncate font-medium').children(member.name),
                h.p
                  .class('text-xs wrap-anywhere text-muted-foreground')
                  .children(formatRoleWithApartment(member, groupingWord))
              ),
            Badge(h, {
              variant: member.status === 'active' ? 'success' : 'warning',
            }).children(member.status === 'active' ? 'Activa' : 'Pendiente')
          )
      )
    );

    const apartmentList =
      available.length === 0
        ? EmptyState(h, {
            icon: icons.Building2,
            title: 'Aún no hay Apartamentos',
            class: tw`m-4`,
          })
        : h.ul.class('divide-y').children(
            available.slice(0, RECENT_LIMIT).map((apartment) =>
              h.li
                .key(apartment._id)
                .class(
                  'flex items-center gap-3 px-6 py-3.5 font-medium wrap-anywhere'
                )
                .children(
                  Icon(h, icons.Building2, {
                    class: tw`size-4 shrink-0 text-primary`,
                  }),
                  formatApartmentLabel(apartment, groupingWord)
                )
            )
          );

    const stats = [
      {
        label: 'Membresías activas',
        value: active.length,
        icon: icons.Users,
        tone: 'primary' as const,
      },
      {
        label: 'Apartamentos',
        value: available.length,
        icon: icons.Building2,
        tone: 'navy' as const,
      },
      {
        label: 'Membresías de Residente',
        value: active.filter((m) => m.role === 'resident').length,
        icon: icons.Home,
      },
      {
        label: 'Invitaciones pendientes',
        value: pending.length,
        icon: icons.MailQuestion,
      },
    ];

    return h.div.class('flex flex-col gap-6').children(
      PageHeader(h, {
        eyebrow: 'Panel del Administrador',
        title: name,
        description: [
          'Gestiona las Membresías y los Apartamentos de tu Unidad residencial.',
        ],
        actions: [
          Button(h)
            .on(
              'click',
              AdminOverviewMessage.OpenedDialog({ dialog: 'invite' })
            )
            .children(Icon(h, icons.UserPlus), 'Invitar persona'),
          Button(h, { variant: 'outline' })
            .on(
              'click',
              AdminOverviewMessage.OpenedDialog({ dialog: 'apartment' })
            )
            .children(Icon(h, icons.Building2), 'Agregar Apartamento'),
        ],
      }),
      h.section
        .attr('aria-label', 'Resumen de la unidad')
        .class('grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4')
        .children(stats.map((tile) => StatCard(h, tile))),
      h.div.class('grid items-start gap-6 xl:grid-cols-3').children(
        (
          [
            {
              title: 'Membresías recientes',
              seeAllLabel: 'Ver todas ',
              section: 'memberships',
              body: recentList,
              extraClass: tw`xl:col-span-2`,
            },
            {
              title: 'Apartamentos',
              seeAllLabel: 'Ver todos ',
              section: 'apartments',
              body: apartmentList,
              extraClass: undefined,
            },
          ] as const
        ).map(({ title, seeAllLabel, section, body, extraClass }) =>
          Card(h, { class: cn('gap-0 pb-0', extraClass) }).children(
            CardHeader(h, { class: tw`items-center border-b pb-4` }).children(
              CardTitle(h).children(title),
              CardAction(h).children(
                Button(h, { variant: 'outline', size: 'sm' })
                  .on('click', AdminOverviewMessage.ClickedSeeAll({ section }))
                  .children(seeAllLabel, Icon(h, icons.ArrowRight))
              )
            ),
            body
          )
        )
      ),
      InviteMembershipDialogFeature.render(h, {
        key: 'invite',
        props: {
          open: model.dialog === 'invite',
          apartments: apartmentRows,
          groupingWord,
          mobile,
        },
        onEmit: closed,
        fallback: () => h.text(''),
      }),
      ApartmentFormDialogFeature.render(h, {
        key: `apartment:${groupingWord}`,
        props: { open: model.dialog === 'apartment', groupingWord, mobile },
        onEmit: closed,
        fallback: () => h.text(''),
      })
    );
  },
});

export const AdminOverview = AdminOverviewNoDeps.pipe(
  Component.provide([MembershipList.layer, ApartmentList.layer])
);
