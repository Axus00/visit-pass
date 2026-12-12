import * as Predicate from 'effect/Predicate';
import * as Result from 'effect/Result';
import * as Schema from 'effect/Schema';
import { AsyncResult } from 'effect/reactivity';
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
  icons,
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

import {
  ApartmentFormDialogFeature,
  InviteMembershipDialogFeature,
} from './WorkspaceFeatures.ts';

/** The workspace sections Inicio links to. */
export const OverviewTarget = Schema.Literals(['memberships', 'apartments']);
export type OverviewTarget = typeof OverviewTarget.Type;

export const AdminOverviewEvents = UiSchema.TaggedEnum({
  Navigated: { section: OverviewTarget },
});

const OverviewDialog = Schema.Literals(['invite', 'apartment']);

export const AdminOverviewMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Finite },
  ClickedInvite: {},
  ClickedAddApartment: {},
  ClosedDialog: {},
  ClickedSeeAll: { section: OverviewTarget },
});

const RECENT_LIMIT = 5;

/**
 * Inicio, the Administrador's dashboard: the same unit-scoped lists the other
 * sections manage, summarised. Active Membresías, available Apartamentos
 * (deactivated ones left out), Residente Membresías and Invitaciones still
 * pending and unexpired, then the five most recent Membresías and the first
 * five Apartamentos. "Invitar persona" and "Agregar Apartamento" open the
 * Membresías and Apartamentos dialogs; "Ver todas" and "Ver todos" ask the
 * workspace for their section.
 */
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
    ClickedInvite: ($) => $.evolve({ dialog: 'invite' }),
    ClickedAddApartment: ($) => $.evolve({ dialog: 'apartment' }),
    ClosedDialog: ($) => $.evolve({ dialog: null }),
    ClickedSeeAll: ($, { section }) =>
      $.emit(AdminOverviewEvents.Navigated({ section })),
  },
  subscriptions: () => [
    minuteClock((now) => AdminOverviewMessage.TickedClock({ now })),
  ],
  view: (h, model) => {
    const { memberships, apartments } = h.queries;
    const { name, groupingWord, mobile } = h.props;

    const typedFailure =
      AsyncResult.isSuccess(memberships) && Result.isFailure(memberships.value)
        ? memberships.value.failure
        : AsyncResult.isSuccess(apartments) &&
            Result.isFailure(apartments.value)
          ? apartments.value.failure
          : null;
    if (Predicate.isNotNull(typedFailure))
      return h.p
        .attr('role', 'alert')
        .class('text-destructive')
        .children(formatUnitAccessError(typedFailure));

    const membershipRows =
      AsyncResult.isSuccess(memberships) && Result.isSuccess(memberships.value)
        ? memberships.value.success
        : null;
    const apartmentRows =
      AsyncResult.isSuccess(apartments) && Result.isSuccess(apartments.value)
        ? apartments.value.success
        : null;
    const now = model.now;
    if (
      Predicate.isNull(membershipRows) ||
      Predicate.isNull(apartmentRows) ||
      Predicate.isNull(now)
    )
      return Skeleton(h, { class: 'h-56 w-full' });

    const active = membershipRows.filter(
      (member) => member.status === 'active'
    );
    const pending = membershipRows.filter(
      (member) =>
        member.status === 'pending' &&
        !MembershipsShared.isInvitationExpired(member, now)
    );
    const available = apartmentRows.filter((apartment) =>
      Predicate.isUndefined(apartment.deactivatedAt)
    );
    const recent = [...active, ...pending]
      .sort((a, b) => b.invitedAt - a.invitedAt)
      .slice(0, RECENT_LIMIT);

    return h.div.class('flex flex-col gap-6').children(
      PageHeader(h, {
        eyebrow: 'Panel del Administrador',
        title: name,
        description: [
          'Gestiona las Membresías y los Apartamentos de tu Unidad residencial.',
        ],
        actions: [
          Button(h)
            .on('click', AdminOverviewMessage.ClickedInvite())
            .children(Icon(h, icons.UserPlus), 'Invitar persona'),
          Button(h, { variant: 'outline' })
            .on('click', AdminOverviewMessage.ClickedAddApartment())
            .children(Icon(h, icons.Building2), 'Agregar Apartamento'),
        ],
      }),
      h.section
        .attr('aria-label', 'Resumen de la unidad')
        .class('grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4')
        .children(
          StatCard(h, {
            label: 'Membresías activas',
            value: active.length,
            icon: icons.Users,
            tone: 'primary',
          }),
          StatCard(h, {
            label: 'Apartamentos',
            value: available.length,
            icon: icons.Building2,
            tone: 'navy',
          }),
          StatCard(h, {
            label: 'Membresías de Residente',
            value: active.filter((member) => member.role === 'resident').length,
            icon: icons.Home,
          }),
          StatCard(h, {
            label: 'Invitaciones pendientes',
            value: pending.length,
            icon: icons.MailQuestion,
          })
        ),
      h.div.class('grid items-start gap-6 xl:grid-cols-3').children(
        Card(h, { class: 'gap-0 pb-0 xl:col-span-2' }).children(
          CardHeader(h, { class: 'items-center border-b pb-4' }).children(
            CardTitle(h).children('Membresías recientes'),
            CardAction(h).children(
              Button(h, { variant: 'outline', size: 'sm' })
                .on(
                  'click',
                  AdminOverviewMessage.ClickedSeeAll({
                    section: 'memberships',
                  })
                )
                .children('Ver todas ', Icon(h, icons.ArrowRight))
            )
          ),
          h.ul.class('divide-y').children(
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
                  member.status === 'active'
                    ? Badge(h, { variant: 'success' }).children('Activa')
                    : Badge(h, { variant: 'warning' }).children('Pendiente')
                )
            )
          )
        ),
        Card(h, { class: 'gap-0 pb-0' }).children(
          CardHeader(h, { class: 'items-center border-b pb-4' }).children(
            CardTitle(h).children('Apartamentos'),
            CardAction(h).children(
              Button(h, { variant: 'outline', size: 'sm' })
                .on(
                  'click',
                  AdminOverviewMessage.ClickedSeeAll({
                    section: 'apartments',
                  })
                )
                .children('Ver todos ', Icon(h, icons.ArrowRight))
            )
          ),
          available.length === 0
            ? EmptyState(h, {
                icon: icons.Building2,
                title: 'Aún no hay Apartamentos',
                class: 'm-4',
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
                        class: 'size-4 shrink-0 text-primary',
                      }),
                      formatApartmentLabel(apartment, groupingWord)
                    )
                )
              )
        )
      ),
      model.dialog === 'invite'
        ? InviteMembershipDialogFeature.render(h, {
            key: 'invite',
            // Drawn only while chosen, as React's was, so it opens at once.
            props: {
              open: true,
              apartments: apartmentRows,
              groupingWord,
              mobile,
            },
            onEmit: { Closed: () => AdminOverviewMessage.ClosedDialog() },
            fallback: () => h.text(''),
          })
        : null,
      model.dialog === 'apartment'
        ? ApartmentFormDialogFeature.render(h, {
            key: 'apartment',
            props: { groupingWord, mobile },
            onEmit: { Closed: () => AdminOverviewMessage.ClosedDialog() },
            fallback: () => h.text(''),
          })
        : null
    );
  },
});

export const AdminOverview = AdminOverviewNoDeps.pipe(
  Component.provide([MembershipList.layer, ApartmentList.layer])
);
