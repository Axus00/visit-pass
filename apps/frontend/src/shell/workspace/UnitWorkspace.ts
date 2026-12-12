import * as Effect from 'effect/Effect';
import * as Predicate from 'effect/Predicate';
import * as Schema from 'effect/Schema';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, UiSchema } from 'effect/ui';
import { Html, HtmlSubscription } from 'effect/ui/html';
import { Menu, Tabs } from 'effect/ui/kit';

import { Id } from '@repo/backend/id';
import * as MembershipsShared from '@repo/backend/shared/memberships';
import {
  Card,
  Icon,
  buttonVariants,
  cn,
  icons,
  menuClasses,
  tabsClasses,
  tw,
} from '@repo/ui';

import { SessionUser } from '#domain/Session';
import {
  type AccessibleUnit,
  formatRole,
  formatRoleWithApartment,
} from '#domain/UnitAccess';
import { PendingInvitations } from '#memberships/components/PendingInvitations';

import { BrandMark } from '../components/Brand.ts';
import { RouteErrorScreen } from '../components/RouteErrorScreen.ts';
import { UserAvatarMenu, menuPositionerClass } from '../components/UserMenu.ts';
import { AccessHub } from '../unitAccess/AccessHub.ts';
import { EnterUnit } from '../unitAccess/EnterUnit.ts';
import { AdminOverview } from './AdminOverview.ts';
import {
  ApartmentsPanelFeature,
  MembershipsPanelFeature,
  UnitSettingsPanelFeature,
} from './WorkspaceFeatures.ts';

const ResidentialUnitId = Id('residentialUnits');

export const WorkspaceSection = Schema.Literals([
  'home',
  'memberships',
  'apartments',
  'settings',
]);
export type WorkspaceSection = typeof WorkspaceSection.Type;

const adminSections = [
  { value: 'home', label: 'Inicio', icon: icons.LayoutDashboard },
  { value: 'memberships', label: 'Membresías', icon: icons.Users },
  { value: 'apartments', label: 'Apartamentos', icon: icons.Building2 },
  { value: 'settings', label: 'Ajustes', icon: icons.Settings },
] as const;

const isWorkspaceSection = Schema.is(WorkspaceSection);

/** Scrolls the page back to the top, as choosing a section does. */
export class ScrollToTop extends Command.Service<ScrollToTop>()(
  'shell/ScrollToTop',
  { args: {} }
) {
  static readonly layer = this.toLayer(
    Effect.succeed(() =>
      Effect.sync(() => {
        globalThis.document.documentElement.scrollTop = 0;
      })
    )
  );
}

export const UnitWorkspaceMessage = UiSchema.TaggedEnum({
  ChangedDesktop: { desktop: Schema.Boolean },
  ChangedMobile: { mobile: Schema.Boolean },
  SelectedSection: { value: Schema.String },
  RequestedSwitcher: { open: Schema.Boolean },
  PickedUnit: { value: Schema.String },
  SettledEnterUnit: {},
  ClickedRetrySection: {},
});

const sidebarTrigger = tw`flex w-full items-center gap-3 rounded-xl border border-sidebar-border bg-sidebar-accent/60 p-3 text-left outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring`;

/**
 * The active Unidad residencial. Sections change the view only; the active
 * Organization still comes from WorkOS.
 *
 * - An Administrador gets the workspace: Inicio, Membresías, Apartamentos and
 *   Ajustes as tabs, in a sidebar from `lg` up and a bottom bar with the
 *   safe-area inset below it. Choosing one scrolls back to the top.
 * - A Residente or Portero gets one card per Membresía in the unit.
 * - With two or more units, a switcher enters another one: WorkOS is synced
 *   first, then the session switches. "Entrando…" shows meanwhile.
 *
 * Pending Invitaciones show above the content.
 */
export const UnitWorkspaceNoDeps = Html.component({
  name: 'UnitWorkspace',
  props: Schema.Struct({
    access: MembershipsShared.MyAccess,
    unitId: ResidentialUnitId,
    user: SessionUser,
  }),
  model: Schema.Struct({
    section: WorkspaceSection,
    desktop: Schema.Boolean,
    mobile: Schema.Boolean,
    switcherOpen: Schema.Boolean,
    enteringUnitId: Schema.NullOr(ResidentialUnitId),
    attempt: Schema.Finite,
  }),
  message: UnitWorkspaceMessage,
}).make({
  init: () => ({
    section: 'home' as const,
    desktop: false,
    mobile: false,
    switcherOpen: false,
    enteringUnitId: null,
    attempt: 0,
  }),
  update: {
    ChangedDesktop: ($, { desktop }) => $.evolve({ desktop }),
    ChangedMobile: ($, { mobile }) => $.evolve({ mobile }),
    SelectedSection: ($, { value }) => {
      if (!isWorkspaceSection(value)) return $.model;

      return $.evolve({ section: value }).run(ScrollToTop.make({}));
    },
    RequestedSwitcher: ($, { open }) => $.evolve({ switcherOpen: open }),
    PickedUnit: ($, { value }) => {
      const target = $.props.access.units.find(
        ({ residentialUnit }) => residentialUnit._id === value
      )?.residentialUnit;
      const isCurrent = value === $.props.unitId;
      const isBusy =
        Predicate.isUndefined(target) ||
        isCurrent ||
        Predicate.isNotNull($.model.enteringUnitId);
      if (isBusy) return $.evolve({ switcherOpen: false });

      return $.evolve({
        switcherOpen: false,
        enteringUnitId: target._id,
      }).run(
        EnterUnit.make({
          residentialUnitId: target._id,
          thenOpenApp: false,
        }).pipe(Command.map(() => UnitWorkspaceMessage.SettledEnterUnit()))
      );
    },
    SettledEnterUnit: ($) => $.evolve({ enteringUnitId: null }),
    ClickedRetrySection: ($) => $.evolve({ attempt: (attempt) => attempt + 1 }),
  },
  subscriptions: () => [
    HtmlSubscription.onMediaQuery('(min-width: 64rem)', (desktop) =>
      UnitWorkspaceMessage.ChangedDesktop({ desktop })
    ),
    HtmlSubscription.onMediaQuery('(max-width: 767px)', (mobile) =>
      UnitWorkspaceMessage.ChangedMobile({ mobile })
    ),
  ],
  view: (h, model) => {
    const { access, user } = h.props;
    const unit = access.units.find(
      ({ residentialUnit }) => residentialUnit._id === h.props.unitId
    );
    if (Predicate.isUndefined(unit)) return h.text('');

    const { residentialUnit, memberships } = unit;
    const { name, groupingWord } = residentialUnit;
    const isAdministrator = memberships.some(
      ({ role }) => role === 'administrator'
    );
    const roles = [
      ...new Set(memberships.map(({ role }) => formatRole(role))),
    ].join(' · ');
    const isSwitching = Predicate.isNotNull(model.enteringUnitId);
    const canSwitch = access.units.length > 1;
    const inSidebar = isAdministrator && model.desktop;

    const invitations =
      access.pendingInvitations.length > 0
        ? PendingInvitations(h, {
            key: 'invitations',
            props: { invitations: access.pendingInvitations },
          })
        : null;

    const switcher = canSwitch
      ? switcherMenu(h, {
          units: access.units,
          current: residentialUnit,
          open: model.switcherOpen,
          inSidebar,
          isAdministrator,
          isSwitching,
          roles,
        })
      : null;

    if (!isAdministrator)
      return AccessHub(h, {
        user,
        title: name,
        description: ['Tus Membresías en esta Unidad residencial.'],
        actions: Predicate.isNull(switcher) ? undefined : [switcher],
        children: [
          invitations,
          h.ul.class('grid gap-4 sm:grid-cols-2').children(
            memberships.map((membership) =>
              h.li.key(membership._id).children(
                Card(h, {
                  class: 'flex-row items-center gap-4 p-5',
                }).children(
                  h.span
                    .class(
                      'grid size-11 shrink-0 place-items-center rounded-xl bg-secondary text-primary'
                    )
                    .children(
                      Icon(
                        h,
                        membership.role === 'resident'
                          ? icons.Home
                          : icons.ShieldCheck
                      )
                    ),
                  h.div
                    .class('min-w-0')
                    .children(
                      h.p
                        .class('font-semibold wrap-anywhere')
                        .children(
                          formatRoleWithApartment(membership, groupingWord)
                        ),
                      h.p
                        .class('text-sm text-success')
                        .children('Membresía activa')
                    )
                )
              )
            )
          ),
        ],
      });

    const retry = UnitWorkspaceMessage.ClickedRetrySection();
    const sectionFailed = (
      result: AsyncResult.AsyncResult<unknown, unknown>
    ) =>
      AsyncResult.isFailure(result)
        ? RouteErrorScreen(h, { onRetry: retry })
        : h.text('');
    // A leaving panel stays drawn until its exit ends; hiding it at once
    // keeps one section on screen, as the React `TabsContent` did.
    const panelClass = cn(
      tabsClasses.panel,
      'flex min-w-0 flex-col gap-6 data-ending-style:hidden'
    );
    const ownMembershipIds = memberships.map(({ _id }) => _id);

    return Tabs(h, {
      props: {
        value: model.section,
        tabs: adminSections.map(({ value }) => ({ value })),
        orientation: model.desktop ? 'vertical' : 'horizontal',
      },
      onEmit: {
        Selected: ({ value }) =>
          UnitWorkspaceMessage.SelectedSection({ value }),
      },
      view: (tabs) =>
        tabs
          .root(
            h.div.class('flex min-h-dvh flex-col bg-background text-foreground')
          )
          .children(
            h.aside
              .class(
                'fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:inset-y-0 lg:right-auto lg:flex lg:w-64 lg:flex-col lg:border-0 lg:bg-sidebar lg:text-sidebar-foreground'
              )
              .children(
                h.div
                  .class('hidden px-5 pt-6 pb-8 lg:block')
                  .children(
                    BrandMark(h, { class: 'text-sidebar-accent-foreground' })
                  ),
                tabs
                  .list(
                    h.div
                      .attr('aria-label', 'Navegación principal')
                      .class(
                        'mx-auto flex max-w-lg items-stretch justify-around px-1 py-2 lg:mx-0 lg:flex-1 lg:flex-col lg:justify-start lg:gap-1 lg:px-3 lg:py-0'
                      )
                  )
                  .children(
                    adminSections.map(({ value, label, icon }) =>
                      tabs
                        .tab({
                          element: h.button.class(
                            'group relative flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl py-1.5 text-[0.65rem] font-medium text-muted-foreground transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-xs lg:h-11 lg:flex-none lg:flex-row lg:gap-3 lg:rounded-lg lg:px-3 lg:text-sm lg:text-sidebar-foreground/85 lg:hover:bg-sidebar-accent lg:hover:text-sidebar-accent-foreground lg:focus-visible:ring-sidebar-ring data-active:text-primary lg:data-active:bg-sidebar-accent lg:data-active:text-sidebar-primary lg:data-active:before:absolute lg:data-active:before:inset-y-2 lg:data-active:before:-left-3 lg:data-active:before:w-1 lg:data-active:before:rounded-r-full lg:data-active:before:bg-sidebar-primary'
                          ),
                          value,
                        })
                        .children(
                          h.span
                            .class(
                              'grid h-8 w-12 place-items-center rounded-full max-lg:group-data-active:bg-primary max-lg:group-data-active:text-primary-foreground lg:size-5'
                            )
                            .children(Icon(h, icon, { class: 'size-5' })),
                          label
                        )
                    )
                  ),
                h.div
                  .class('mt-auto hidden p-3 lg:block')
                  .children(model.desktop ? switcher : null)
              ),
            h.div.class('flex min-w-0 flex-1 flex-col lg:pl-64').children(
              h.header
                .class(
                  'sticky top-0 z-20 border-b bg-background/85 backdrop-blur-md'
                )
                .children(
                  h.div
                    .class(
                      'mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6'
                    )
                    .children(
                      h.span
                        .class(
                          'grid size-9 shrink-0 place-items-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground lg:hidden'
                        )
                        .children(
                          Icon(h, icons.ShieldCheck, { class: 'size-5' })
                        ),
                      h.div
                        .class('flex min-w-0 flex-1 flex-col leading-tight')
                        .children(
                          h.h2.class('truncate font-semibold').children(name),
                          h.p
                            .class(
                              'text-xs wrap-anywhere text-muted-foreground'
                            )
                            .children(isSwitching ? 'Entrando…' : roles)
                        ),
                      model.desktop ? null : switcher,
                      UserAvatarMenu(h, { key: 'user-menu', props: { user } })
                    )
                ),
              h.main
                .class(
                  'mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 pt-6 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-6 lg:pt-8 lg:pb-12'
                )
                .children(
                  invitations,
                  tabs
                    .panel({
                      element: h.div
                        .attr('data-slot', 'tabs-content')
                        .class(panelClass),
                      value: 'home',
                    })
                    ?.children(
                      AdminOverview(h, {
                        key: `home#${model.attempt}`,
                        props: { name, groupingWord, mobile: model.mobile },
                        onEmit: {
                          Navigated: ({ section }) =>
                            UnitWorkspaceMessage.SelectedSection({
                              value: section,
                            }),
                        },
                        fallback: () => RouteErrorScreen(h, { onRetry: retry }),
                      })
                    ) ?? null,
                  tabs
                    .panel({
                      element: h.div
                        .attr('data-slot', 'tabs-content')
                        .class(panelClass),
                      value: 'memberships',
                    })
                    ?.children(
                      MembershipsPanelFeature.render(h, {
                        key: `memberships#${model.attempt}`,
                        props: {
                          groupingWord,
                          ownMembershipIds,
                          mobile: model.mobile,
                        },
                        fallback: sectionFailed,
                      })
                    ) ?? null,
                  tabs
                    .panel({
                      element: h.div
                        .attr('data-slot', 'tabs-content')
                        .class(panelClass),
                      value: 'apartments',
                    })
                    ?.children(
                      ApartmentsPanelFeature.render(h, {
                        key: `apartments#${model.attempt}`,
                        props: { groupingWord, mobile: model.mobile },
                        fallback: sectionFailed,
                      })
                    ) ?? null,
                  tabs
                    .panel({
                      element: h.div
                        .attr('data-slot', 'tabs-content')
                        .class(panelClass),
                      value: 'settings',
                    })
                    ?.children(
                      UnitSettingsPanelFeature.render(h, {
                        key: `settings#${model.attempt}`,
                        props: { groupingWord },
                        fallback: sectionFailed,
                      })
                    ) ?? null
                )
            )
          ),
    });
  },
});

/**
 * "Cambiar de Unidad residencial": every unit the person belongs to, with its
 * Roles; the current one is checked and can't be picked. In the desktop
 * sidebar it is a card above the account; elsewhere an outline button.
 */
const switcherMenu = (
  h: Html.H<typeof UnitWorkspaceMessage.Type>,
  options: {
    readonly units: ReadonlyArray<AccessibleUnit>;
    readonly current: AccessibleUnit['residentialUnit'];
    readonly open: boolean;
    readonly inSidebar: boolean;
    readonly isAdministrator: boolean;
    readonly isSwitching: boolean;
    readonly roles: string;
  }
) => {
  const group = 'units';
  const items = options.units.map(({ residentialUnit }) => ({
    value: residentialUnit._id,
    label: residentialUnit.name,
    disabled: residentialUnit._id === options.current._id,
  }));
  const triggerElement = options.inSidebar
    ? h.button.class(sidebarTrigger)
    : h.button.attr('data-slot', 'button').class(
        cn(
          buttonVariants({
            variant: 'outline',
            size: options.isAdministrator ? 'icon' : 'default',
          })
        )
      );

  return Menu(h, {
    key: 'switcher',
    props: {
      open: options.open,
      items,
      disabled: options.isSwitching,
      side: options.inSidebar ? 'top' : 'bottom',
      align: options.inSidebar ? 'start' : 'end',
      sideOffset: 4,
    },
    onEmit: {
      RequestedOpen: () =>
        UnitWorkspaceMessage.RequestedSwitcher({ open: true }),
      RequestedClose: () =>
        UnitWorkspaceMessage.RequestedSwitcher({ open: false }),
      Picked: ({ value }) => UnitWorkspaceMessage.PickedUnit({ value }),
      Highlighted: () => undefined,
      RequestedQuery: () => undefined,
      Settled: () => undefined,
    },
    view: (menu) =>
      h.div.style({ display: 'contents' }).children(
        menu
          .trigger({
            element: triggerElement.attrs({
              'data-slot': 'dropdown-menu-trigger',
              'aria-label': 'Cambiar de Unidad residencial',
            }),
            disabled: options.isSwitching,
          })
          .children(
            options.inSidebar
              ? h.span
                  .class('flex min-w-0 flex-1 flex-col leading-tight')
                  .children(
                    h.span
                      .class(
                        'truncate text-sm font-semibold text-sidebar-accent-foreground'
                      )
                      .children(options.current.name),
                    h.span
                      .class('truncate text-xs text-sidebar-primary')
                      .children(options.roles)
                  )
              : null,
            options.isAdministrator
              ? null
              : options.isSwitching
                ? 'Entrando…'
                : 'Cambiar de unidad',
            Icon(h, icons.ChevronsUpDown, { class: 'size-4' })
          ),
        menu.open || menu.mounted
          ? menu.positioner(h.div.class(menuPositionerClass)).children(
              menu
                .popup(
                  h.div
                    .attr('data-slot', 'dropdown-menu-content')
                    .class(
                      cn(menuClasses.popup, 'w-72 max-w-[calc(100vw-2rem)]')
                    )
                )
                .children(
                  menu
                    .group({
                      element: h.div.attr('data-slot', 'dropdown-menu-group'),
                      group,
                    })
                    .children(
                      menu
                        .groupLabel({
                          element: h.div
                            .attr('data-slot', 'dropdown-menu-label')
                            .class(menuClasses.groupLabel),
                          group,
                        })
                        .children('Mis Unidades residenciales'),
                      ...options.units.map((candidate) => {
                        const target = candidate.residentialUnit;
                        const isCurrent = target._id === options.current._id;
                        return menu
                          .item({
                            element: h.div.attrs({
                              'data-slot': 'dropdown-menu-item',
                              'data-variant': 'default',
                              class: menuClasses.item,
                            }),
                            value: target._id,
                          })
                          .children(
                            Icon(h, icons.Check, {
                              class: isCurrent ? undefined : 'invisible',
                            }),
                            h.span
                              .class('flex min-w-0 flex-col')
                              .children(
                                h.span
                                  .class('truncate font-medium')
                                  .children(target.name),
                                h.span
                                  .class('text-xs text-muted-foreground')
                                  .children(
                                    candidate.memberships
                                      .map((membership) =>
                                        formatRoleWithApartment(
                                          membership,
                                          target.groupingWord
                                        )
                                      )
                                      .join(' · ')
                                  )
                              )
                          );
                      })
                    )
                )
            )
          : null
      ),
  });
};

export const UnitWorkspace = UnitWorkspaceNoDeps.pipe(
  Component.provide([EnterUnit.layer, ScrollToTop.layer])
);
