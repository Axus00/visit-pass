import { AppNavigation } from '#routes';
import { Effect, Predicate, Schema } from 'effect';
import { AsyncResult } from 'effect/reactivity';
import { Command, Component, Router, UiSchema, type View } from 'effect/ui';
import { Html, HtmlSubscription } from 'effect/ui/html';
import { Tabs } from 'effect/ui/kit';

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

import { DropdownMenu } from '#common/components/DropdownMenu';
import { SessionUser } from '#domain/Session';
import {
  type AccessibleUnit,
  formatRole,
  formatRoleWithApartment,
} from '#domain/UnitAccess';
import { BrandMark } from '#shell/components/Brand';
import { RouteErrorScreen } from '#shell/components/RouteErrorScreen';
import { UserAvatarMenu } from '#shell/components/UserMenu';
import { AccessHub } from '#shell/unitAccess/AccessHub';
import { EnterUnit } from '#shell/unitAccess/EnterUnit';

import { AdminOverview } from './AdminOverview.ts';
import {
  ApartmentsPanelFeature,
  MembershipsPanelFeature,
  PendingInvitationsFeature,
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

/** Each section, in navigation order, with the URL that shows it. */
const adminSections = [
  {
    value: 'home',
    label: 'Inicio',
    icon: icons.LayoutDashboard,
    route: AppNavigation.AppHome,
  },
  {
    value: 'memberships',
    label: 'Membresías',
    icon: icons.Users,
    route: AppNavigation.AppMemberships,
  },
  {
    value: 'apartments',
    label: 'Apartamentos',
    icon: icons.Building2,
    route: AppNavigation.AppApartments,
  },
  {
    value: 'settings',
    label: 'Ajustes',
    icon: icons.Settings,
    route: AppNavigation.AppSettings,
  },
] as const;

/** Whether the Usuario is an Administrador of the unit `unitId`. */
const isAdministratorOf = (
  access: MembershipsShared.MyAccess,
  unitId: string
) =>
  access.units.some(
    ({ residentialUnit, memberships }) =>
      residentialUnit._id === unitId &&
      memberships.some(({ role }) => role === 'administrator')
  );

/** Replaces a section URL the workspace cannot show with Inicio's. */
const ShowHome = AppNavigation.AppHome.replace().pipe(Command.asNoop);

/** Scrolls the page to the top when switching workspace sections. */
export const ScrollToTop = Command.make('shell/ScrollToTop', {}, () =>
  Effect.sync(() => {
    globalThis.document.documentElement.scrollTop = 0;
    return Component.noop;
  })
);

export const UnitWorkspaceMessage = UiSchema.TaggedEnum({
  ChangedDesktop: { desktop: Schema.Boolean },
  SelectedSection: { value: Schema.String },
  PickedUnit: { value: Schema.String },
  SettledEnterUnit: {},
  ClickedRetrySection: {},
  ReachedUnavailableSection: {},
});
type UnitWorkspaceMessage = typeof UnitWorkspaceMessage.Type;

const cls = {
  sidebarTrigger: tw`flex w-full items-center gap-3 rounded-xl border border-sidebar-border bg-sidebar-accent/60 p-3 text-left outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring`,
  panel: cn(
    tabsClasses.panel,
    'flex min-w-0 flex-col gap-6 data-ending-style:hidden'
  ),
  aside: tw`fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:inset-y-0 lg:right-auto lg:flex lg:w-64 lg:flex-col lg:border-0 lg:bg-sidebar lg:text-sidebar-foreground`,
  tabList: tw`mx-auto flex max-w-lg items-stretch justify-around px-1 py-2 lg:mx-0 lg:flex-1 lg:flex-col lg:justify-start lg:gap-1 lg:px-3 lg:py-0`,
  tab: tw`group relative flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl py-1.5 text-[0.65rem] font-medium text-muted-foreground transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-xs lg:h-11 lg:flex-none lg:flex-row lg:gap-3 lg:rounded-lg lg:px-3 lg:text-sm lg:text-sidebar-foreground/85 lg:hover:bg-sidebar-accent lg:hover:text-sidebar-accent-foreground lg:focus-visible:ring-sidebar-ring data-active:text-primary lg:data-active:bg-sidebar-accent lg:data-active:text-sidebar-primary lg:data-active:before:absolute lg:data-active:before:inset-y-2 lg:data-active:before:-left-3 lg:data-active:before:w-1 lg:data-active:before:rounded-r-full lg:data-active:before:bg-sidebar-primary`,
  tabIcon: tw`grid h-8 w-12 place-items-center rounded-full max-lg:group-data-active:bg-primary max-lg:group-data-active:text-primary-foreground lg:size-5`,
  header: tw`sticky top-0 z-20 border-b bg-background/85 backdrop-blur-md`,
  headerInner: tw`mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6`,
  mobileBadge: tw`grid size-9 shrink-0 place-items-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground lg:hidden`,
  main: tw`mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 pt-6 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-6 lg:pt-8 lg:pb-12`,
  memberIcon: tw`grid size-11 shrink-0 place-items-center rounded-xl bg-secondary text-primary`,
  sidebarName: tw`truncate text-sm font-semibold text-sidebar-accent-foreground`,
};

const menuItemAttrs = {
  'data-slot': 'dropdown-menu-item',
  'data-variant': 'default',
} as const;

const UnitSwitcher = (
  h: Html.H<UnitWorkspaceMessage>,
  options: {
    readonly units: ReadonlyArray<AccessibleUnit>;
    readonly current: AccessibleUnit['residentialUnit'];
    readonly roles: string;
    readonly inSidebar: boolean;
    readonly isAdministrator: boolean;
    readonly switching: boolean;
  }
) => {
  const { units, current, roles, inSidebar, isAdministrator, switching } =
    options;
  const triggerClass = inSidebar
    ? cls.sidebarTrigger
    : cn(
        buttonVariants({
          variant: 'outline',
          size: isAdministrator ? 'icon' : 'default',
        })
      );

  return DropdownMenu(h, {
    key: 'switcher',
    props: {
      items: units.map(({ residentialUnit }) => ({
        value: residentialUnit._id,
        label: residentialUnit.name,
        disabled: residentialUnit._id === current._id,
      })),
      disabled: switching,
      side: inSidebar ? 'top' : 'bottom',
      align: inSidebar ? 'start' : 'end',
      sideOffset: 4,
      popupClass: tw`w-72 max-w-[calc(100vw-2rem)]`,
    },
    onEmit: {
      Picked: ({ value }) => UnitWorkspaceMessage.PickedUnit({ value }),
    },
    view: (menu) => {
      const trigger = menu
        .trigger({
          element: h.button
            .attrs({
              'data-slot': 'dropdown-menu-trigger',
              'aria-label': 'Cambiar de Unidad residencial',
            })
            .class(triggerClass),
          disabled: switching,
        })
        .children(
          inSidebar &&
            h.span
              .class('flex min-w-0 flex-1 flex-col leading-tight')
              .children(
                h.span.class(cls.sidebarName).children(current.name),
                h.span
                  .class('truncate text-xs text-sidebar-primary')
                  .children(roles)
              ),
          !isAdministrator && (switching ? 'Entrando…' : 'Cambiar de unidad'),
          Icon(h, icons.ChevronsUpDown, { class: tw`size-4` })
        );
      const rows = units.map(({ residentialUnit: target, memberships }) => {
        const subtitle = memberships
          .map((item) => formatRoleWithApartment(item, target.groupingWord))
          .join(' · ');
        const checkClass =
          target._id === current._id ? undefined : tw`invisible`;
        return menu
          .item({
            element: h.div.attrs(menuItemAttrs).class(menuClasses.item),
            value: target._id,
          })
          .children(
            Icon(h, icons.Check, { class: checkClass }),
            h.span
              .class('flex min-w-0 flex-col')
              .children(
                h.span.class('truncate font-medium').children(target.name),
                h.span.class('text-xs text-muted-foreground').children(subtitle)
              )
          );
      });
      const popup =
        menu.shown &&
        menu.positioner(h.div).children(
          menu.popup(h.div).children(
            menu
              .group({
                element: h.div.attr('data-slot', 'dropdown-menu-group'),
                group: 'units',
              })
              .children(
                menu
                  .groupLabel({
                    element: h.div
                      .attr('data-slot', 'dropdown-menu-label')
                      .class(menuClasses.groupLabel),
                    group: 'units',
                  })
                  .children('Mis Unidades residenciales'),
                rows
              )
          )
        );
      return h.div.style({ display: 'contents' }).children(trigger, popup);
    },
  });
};

/**
 * Active Unidad residencial: tabbed sidebar/bottom-bar workspace for
 * Administradores, or membership cards for Residentes and Porteros, with a
 * unit switcher when multiple units are accessible.
 */
export const UnitWorkspaceNoDeps = Html.component({
  name: 'UnitWorkspace',
  props: Schema.Struct({
    access: MembershipsShared.MyAccess,
    unitId: ResidentialUnitId,
    user: SessionUser,
    mobile: Schema.Boolean,
    /** The section the URL names; only an Administrador sees one past Inicio. */
    section: WorkspaceSection,
  }),
  model: Schema.Struct({
    desktop: Schema.Boolean,
    switching: Schema.Boolean,
    attempt: Schema.Finite,
  }),
  message: UnitWorkspaceMessage,
}).make({
  init: ($) => {
    const model = { desktop: false, switching: false, attempt: 0 };
    const { section, access, unitId } = $.props;
    const isUnavailable =
      section !== 'home' && !isAdministratorOf(access, unitId);
    return isUnavailable ? $.set(model).run(ShowHome) : model;
  },
  onPropsChange: ({ section, access, unitId }) => {
    const isUnavailable =
      section !== 'home' && !isAdministratorOf(access, unitId);
    return isUnavailable
      ? UnitWorkspaceMessage.ReachedUnavailableSection()
      : undefined;
  },
  update: {
    ChangedDesktop: ($, { desktop }) => $.evolve({ desktop }),
    SelectedSection: ($, { value }) => {
      const target = adminSections.find((section) => section.value === value);
      const isNoMove =
        Predicate.isUndefined(target) || value === $.props.section;
      if (isNoMove) return $.model;

      return $.run(
        target.route.push().pipe(Command.asNoop),
        ScrollToTop.make()
      );
    },
    PickedUnit: ($, { value }) => {
      const target = $.props.access.units.find(
        ({ residentialUnit }) => residentialUnit._id === value
      )?.residentialUnit;
      const cannotSwitch =
        Predicate.isUndefined(target) ||
        value === $.props.unitId ||
        $.model.switching;
      if (cannotSwitch) return $.model;

      return $.evolve({ switching: true }).run(
        EnterUnit.make({
          residentialUnitId: target._id,
          thenOpenApp: false,
        }).pipe(Command.map(() => UnitWorkspaceMessage.SettledEnterUnit()))
      );
    },
    SettledEnterUnit: ($) => $.evolve({ switching: false }),
    ClickedRetrySection: ($) => $.evolve({ attempt: (n) => n + 1 }),
    ReachedUnavailableSection: ($) => $.run(ShowHome),
  },
  subscriptions: () => [
    HtmlSubscription.onMediaQuery('(min-width: 64rem)', (desktop) =>
      UnitWorkspaceMessage.ChangedDesktop({ desktop })
    ),
  ],
  view: (h, model) => {
    const { access, user, mobile } = h.props;
    const unit = access.units.find(
      ({ residentialUnit }) => residentialUnit._id === h.props.unitId
    );
    if (Predicate.isUndefined(unit)) return h.text('');

    const { residentialUnit, memberships } = unit;
    const { name, groupingWord } = residentialUnit;
    const isAdministrator = isAdministratorOf(access, h.props.unitId);
    const roles = [
      ...new Set(memberships.map(({ role }) => formatRole(role))),
    ].join(' · ');

    const invitations =
      access.pendingInvitations.length > 0 &&
      PendingInvitationsFeature.render(h, {
        fallback: () => h.text(''),
        key: 'invitations',
        props: { invitations: access.pendingInvitations },
      });

    const switcher =
      access.units.length > 1 &&
      UnitSwitcher(h, {
        units: access.units,
        current: residentialUnit,
        roles,
        inSidebar: isAdministrator && model.desktop,
        isAdministrator,
        switching: model.switching,
      });

    if (!isAdministrator)
      return AccessHub(h, {
        user,
        title: name,
        description: ['Tus Membresías en esta Unidad residencial.'],
        actions: switcher ? [switcher] : undefined,
        children: [
          invitations,
          h.ul.class('grid gap-4 sm:grid-cols-2').children(
            memberships.map((m) =>
              h.li.key(m._id).children(
                Card(h, {
                  class: tw`flex-row items-center gap-4 p-5`,
                }).children(
                  h.span
                    .class(cls.memberIcon)
                    .children(
                      Icon(
                        h,
                        m.role === 'resident' ? icons.Home : icons.ShieldCheck
                      )
                    ),
                  h.div
                    .class('min-w-0')
                    .children(
                      h.p
                        .class('font-semibold wrap-anywhere')
                        .children(formatRoleWithApartment(m, groupingWord)),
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

    const fallback = (result: AsyncResult.AsyncResult<unknown, unknown>) =>
      AsyncResult.isFailure(result)
        ? RouteErrorScreen(h, {
            onRetry: UnitWorkspaceMessage.ClickedRetrySection(),
          })
        : h.text('');

    const header = h.header
      .class(cls.header)
      .children(
        h.div
          .class(cls.headerInner)
          .children(
            h.span
              .class(cls.mobileBadge)
              .children(Icon(h, icons.ShieldCheck, { class: tw`size-5` })),
            h.div
              .class('flex min-w-0 flex-1 flex-col leading-tight')
              .children(
                h.h2.class('truncate font-semibold').children(name),
                h.p
                  .class('text-xs wrap-anywhere text-muted-foreground')
                  .children(model.switching ? 'Entrando…' : roles)
              ),
            !model.desktop && switcher,
            UserAvatarMenu(h, { key: 'user-menu', props: { user } })
          )
      );

    return Tabs(h, {
      props: {
        value: h.props.section,
        tabs: adminSections.map(({ value }) => ({ value })),
        orientation: model.desktop ? 'vertical' : 'horizontal',
      },
      onEmit: {
        Selected: ({ value }) =>
          UnitWorkspaceMessage.SelectedSection({ value }),
      },
      view: (tabs) => {
        const key = (s: WorkspaceSection) => `${s}#${model.attempt}`;
        const panel = <R>(
          value: WorkspaceSection,
          content: View.Content<UnitWorkspaceMessage, R>
        ) =>
          tabs
            .panel({
              element: h.div.attr('data-slot', 'tabs-content').class(cls.panel),
              value,
            })
            ?.children(content);

        const aside = h.aside
          .class(cls.aside)
          .children(
            h.div
              .class('hidden px-5 pt-6 pb-8 lg:block')
              .children(
                BrandMark(h, { class: tw`text-sidebar-accent-foreground` })
              ),
            tabs
              .list(
                h.div
                  .attr('aria-label', 'Navegación principal')
                  .class(cls.tabList)
              )
              .children(
                adminSections.map(({ value, label, icon }) =>
                  tabs
                    .tab({ element: h.button.class(cls.tab), value })
                    .children(
                      h.span
                        .class(cls.tabIcon)
                        .children(Icon(h, icon, { class: tw`size-5` })),
                      label
                    )
                )
              ),
            h.div
              .class('mt-auto hidden p-3 lg:block')
              .children(model.desktop && switcher)
          );

        return tabs
          .root(
            h.div.class('flex min-h-dvh flex-col bg-background text-foreground')
          )
          .children(
            aside,
            h.div.class('flex min-w-0 flex-1 flex-col lg:pl-64').children(
              header,
              h.main.class(cls.main).children(
                invitations,
                panel(
                  'home',
                  AdminOverview(h, {
                    key: key('home'),
                    props: { name, groupingWord, mobile },
                    onEmit: {
                      Navigated: ({ section }) =>
                        UnitWorkspaceMessage.SelectedSection({
                          value: section,
                        }),
                    },
                    fallback,
                  })
                ),
                panel(
                  'memberships',
                  MembershipsPanelFeature.render(h, {
                    key: key('memberships'),
                    props: {
                      groupingWord,
                      ownMembershipIds: memberships.map(({ _id }) => _id),
                      mobile,
                    },
                    fallback,
                  })
                ),
                panel(
                  'apartments',
                  ApartmentsPanelFeature.render(h, {
                    key: key('apartments'),
                    props: { groupingWord, mobile },
                    fallback,
                  })
                ),
                panel(
                  'settings',
                  UnitSettingsPanelFeature.render(h, {
                    key: key('settings'),
                    props: { groupingWord },
                    fallback,
                  })
                )
              )
            )
          );
      },
    });
  },
});

export const UnitWorkspace = UnitWorkspaceNoDeps.pipe(
  Component.provide([EnterUnit.layer, Router.Push.layer, Router.Replace.layer])
);
