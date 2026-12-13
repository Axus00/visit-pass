/**
 * PROTOTYPE (throwaway, branch `prototype/turnos-admin`).
 *
 * Question: how does the Administrador consult the unit's Turnos and their
 * Reportes de turno, and how does a «Turnos» section fit the panel?
 *
 * Three variants of a new «Turnos» section (`/app/turnos` once built) inside
 * a copy of the Administrador's workspace frame, switchable with `?variant=`
 * on `/sandbox/prototype-turnos-admin`, with in-memory data and a frozen
 * clock. Inicio shows the two mockup cards it would gain; the other sections
 * are placeholders. Reenviar and Descargar are simulated.
 */
import { AppNavigation } from '#routes';
import { Effect, Schema } from 'effect';
import { Command, Component, Router } from 'effect/ui';
import { Html, HtmlSubscription } from 'effect/ui/html';

import {
  Badge,
  Button,
  Card,
  CardAction,
  CardHeader,
  CardTitle,
  Icon,
  cn,
  icons,
  tw,
} from '@repo/ui';

import {
  EmptyState,
  InitialsAvatar,
  PageHeader,
  StatCard,
} from '#common/components/PageParts';
import { PrototypeSwitcher } from '#common/components/PrototypeSwitcher';
import { BrandMark } from '#shell/components/Brand';

import {
  Msg,
  type Section,
  TurnosPrototypeModel,
  VARIANTS,
  type VariantContext,
} from './TurnosPrototypeMessage.ts';
import { VariantA } from './VariantA.ts';
import { VariantB } from './VariantB.ts';
import { VariantC } from './VariantC.ts';
import {
  ADMIN_NAME,
  NOW,
  TODAY,
  UNIT_NAME,
  initialTurnos,
  isOpen,
  shiftDay,
} from './turnosPrototypeData.ts';
import { OnDutyCard, RecentReportsCard } from './turnosPrototypeParts.ts';

type H = Html.H<Msg>;

const sections: ReadonlyArray<{
  readonly value: Section;
  readonly label: string;
  readonly icon: Icon;
  readonly url: string;
}> = [
  { value: 'home', label: 'Inicio', icon: icons.LayoutDashboard, url: '/app' },
  { value: 'turnos', label: 'Turnos', icon: icons.History, url: '/app/turnos' },
  {
    value: 'memberships',
    label: 'Membresías',
    icon: icons.Users,
    url: '/app/membresias',
  },
  {
    value: 'apartments',
    label: 'Apartamentos',
    icon: icons.Building2,
    url: '/app/apartamentos',
  },
  {
    value: 'settings',
    label: 'Ajustes',
    icon: icons.Settings,
    url: '/app/ajustes',
  },
];

const cls = {
  aside: tw`fixed inset-x-0 bottom-0 z-30 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:inset-y-0 lg:right-auto lg:flex lg:w-64 lg:flex-col lg:border-0 lg:bg-sidebar lg:text-sidebar-foreground`,
  tabList: tw`mx-auto flex max-w-lg items-stretch justify-around px-1 py-2 lg:mx-0 lg:flex-1 lg:flex-col lg:justify-start lg:gap-1 lg:px-3 lg:py-0`,
  tab: tw`group relative flex min-w-0 flex-1 flex-col items-center gap-1 rounded-xl py-1.5 text-[0.65rem] font-medium text-muted-foreground transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring sm:text-xs lg:h-11 lg:flex-none lg:flex-row lg:gap-3 lg:rounded-lg lg:px-3 lg:text-sm lg:text-sidebar-foreground/85 lg:hover:bg-sidebar-accent lg:hover:text-sidebar-accent-foreground lg:focus-visible:ring-sidebar-ring data-active:text-primary lg:data-active:bg-sidebar-accent lg:data-active:text-sidebar-primary lg:data-active:before:absolute lg:data-active:before:inset-y-2 lg:data-active:before:-left-3 lg:data-active:before:w-1 lg:data-active:before:rounded-r-full lg:data-active:before:bg-sidebar-primary`,
  tabIcon: tw`grid h-8 w-12 place-items-center rounded-full max-lg:group-data-active:bg-primary max-lg:group-data-active:text-primary-foreground lg:size-5`,
  header: tw`sticky top-0 z-20 border-b bg-background/85 backdrop-blur-md`,
  headerInner: tw`mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-6`,
  mobileBadge: tw`grid size-9 shrink-0 place-items-center rounded-xl bg-sidebar-primary text-sidebar-primary-foreground lg:hidden`,
  main: tw`mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6 px-4 pt-6 pb-[calc(9rem+env(safe-area-inset-bottom))] sm:px-6 lg:pt-8 lg:pb-24`,
};

const FinishResend = Command.make(
  'prototype-turnos/FinishResend',
  { args: { id: Schema.String, sendId: Schema.String } },
  ({ id, sendId }) =>
    Effect.sleep(1800).pipe(Effect.as(Msg.SettledResend({ id, sendId })))
);

const FinishDelivery = Command.make(
  'prototype-turnos/FinishDelivery',
  { args: { id: Schema.String, sendId: Schema.String } },
  ({ id, sendId }) =>
    Effect.sleep(2500).pipe(Effect.as(Msg.SettledDelivery({ id, sendId })))
);

const ClearFlash = Command.make(
  'prototype-turnos/ClearFlash',
  { args: { flashId: Schema.Finite } },
  ({ flashId }) =>
    Effect.sleep(3500).pipe(Effect.as(Msg.ClearedFlash({ flashId })))
);

const withStatus = (
  model: TurnosPrototypeModel,
  id: string,
  sendId: string,
  from: string,
  to: 'sent' | 'delivered'
) =>
  model.turnos.map((t) =>
    t.id !== id
      ? t
      : {
          ...t,
          sends: t.sends.map((s) =>
            s.id !== sendId
              ? s
              : {
                  ...s,
                  recipients: s.recipients.map((r) =>
                    r.status === from ? { ...r, status: to } : r
                  ),
                }
          ),
        }
  );

const HomeSection = (h: H, model: TurnosPrototypeModel) =>
  h.div.class('flex flex-col gap-6').children(
    h.p
      .class(
        'flex items-start gap-2 rounded-lg border border-dashed border-primary/40 bg-primary/5 px-3 py-2 text-sm'
      )
      .children(
        Icon(h, icons.Info, { class: tw`mt-0.5 size-4 shrink-0 text-primary` }),
        'Prototipo: Inicio conserva su contenido y suma, como en el mockup, «En turno ahora» y «Reportes de turno», que llevan a Turnos.'
      ),
    PageHeader(h, {
      eyebrow: 'Panel del Administrador',
      title: UNIT_NAME,
      description: [
        'Gestiona las Membresías y los Apartamentos de tu Unidad residencial.',
      ],
      actions: [
        Button(h, { disabled: true }).children(
          Icon(h, icons.UserPlus),
          'Invitar persona'
        ),
        Button(h, { variant: 'outline', disabled: true }).children(
          Icon(h, icons.Building2),
          'Agregar Apartamento'
        ),
      ],
    }),
    h.section.class('grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4').children(
      [
        {
          label: 'Membresías activas',
          value: 14,
          icon: icons.Users,
          tone: 'primary' as const,
        },
        {
          label: 'Apartamentos',
          value: 48,
          icon: icons.Building2,
          tone: 'navy' as const,
        },
        {
          label: 'Porteros en turno',
          value: model.turnos.filter(isOpen).length,
          icon: icons.ShieldCheck,
        },
        {
          label: 'Invitaciones pendientes',
          value: 2,
          icon: icons.MailQuestion,
        },
      ].map((tile) => StatCard(h, tile))
    ),
    h.div.class('grid items-start gap-6 xl:grid-cols-3').children(
      Card(h, { class: tw`gap-0 pb-0 xl:col-span-2` }).children(
        CardHeader(h, { class: tw`items-center border-b pb-4` }).children(
          CardTitle(h).children('Membresías recientes'),
          CardAction(h).children(
            Button(h, {
              variant: 'outline',
              size: 'sm',
              disabled: true,
            }).children('Ver todas', Icon(h, icons.ArrowRight))
          )
        ),
        h.ul.class('divide-y').children(
          [
            ['Elena Ríos', 'Portero', true],
            ['Luisa Ortiz', 'Portero', true],
            ['Andrés Mejía', 'Residente · Torre 1 · 302', true],
            ['Paula Cárdenas', 'Residente · Torre 2 · 1104', false],
          ].map(([name, role, active]) =>
            h.li.class('flex items-center gap-3 px-4 py-4 sm:px-6').children(
              InitialsAvatar(h, {
                initials: String(name)
                  .split(' ')
                  .map((w) => w[0])
                  .join(''),
              }),
              h.div
                .class('min-w-0 flex-1')
                .children(
                  h.p(String(name)).class('truncate font-medium'),
                  h.p(String(role)).class('text-xs text-muted-foreground')
                ),
              Badge(h, { variant: active ? 'success' : 'warning' }).children(
                active ? 'Activa' : 'Pendiente'
              )
            )
          )
        )
      ),
      h.div
        .class('flex flex-col gap-6')
        .children(
          OnDutyCard(h, model.turnos),
          RecentReportsCard(
            h,
            model.turnos,
            Msg.SelectedSection({ value: 'turnos' })
          )
        )
    )
  );

const Placeholder = (h: H, label: string) =>
  EmptyState(h, {
    icon: icons.LayoutDashboard,
    title: `${label}: sección existente`,
    description: 'Fuera del prototipo. Vuelve a Turnos o a Inicio.',
    class: tw`py-24`,
  });

/** `/sandbox/prototype-turnos-admin?variant=A|B|C`. */
export const TurnosPrototypePageNoDeps = Html.component({
  name: 'TurnosPrototypePage',
  props: Schema.Struct({ variant: Schema.String, mobile: Schema.Boolean }),
  model: TurnosPrototypeModel,
  message: Msg,
}).make({
  init: () => ({
    section: 'turnos' as const,
    turnos: initialTurnos,
    selectedId: null,
    detailOpen: false,
    portero: 'all',
    period: '30',
    date: '',
    day: TODAY,
    page: 0,
    expanded: [],
    flash: null,
    flashId: 0,
    desktop: false,
  }),
  update: {
    SelectedSection: ($, { value }) =>
      $.evolve({ section: value, detailOpen: false }),
    PickedTurno: ($, { id }) => {
      const turno = $.model.turnos.find((t) => t.id === id);
      const day = turno === undefined ? $.model.day : TODAY;
      const isTimeline = $.props.variant === 'C';
      return $.evolve({
        section: 'turnos',
        selectedId: id,
        detailOpen: true,
        expanded: isTimeline ? [id] : $.model.expanded,
        day:
          isTimeline && turno !== undefined && isOpen(turno)
            ? day
            : $.model.day,
      });
    },
    ClosedDetail: ($) => $.evolve({ detailOpen: false }),
    PickedPortero: ($, { value }) => $.evolve({ portero: value, page: 0 }),
    PickedPeriod: ($, { value }) =>
      $.evolve({ period: value, date: '', page: 0 }),
    ChangedDate: ($, { value }) => $.evolve({ date: value, page: 0 }),
    ChangedDay: ($, { value }) =>
      $.evolve({ day: value > TODAY ? TODAY : value, expanded: [] }),
    SteppedDay: ($, { delta }) => {
      const next = shiftDay($.model.day, delta);
      return $.evolve({ day: next > TODAY ? TODAY : next, expanded: [] });
    },
    ChangedPage: ($, { page }) => $.evolve({ page: Math.max(0, page) }),
    ClickedDownload: ($, { id }) => {
      const turno = $.model.turnos.find((t) => t.id === id);
      if (turno === undefined) return $.model;
      const flashId = $.model.flashId + 1;
      return $.evolve({
        flash: `Descarga simulada: ${turno.fileName}`,
        flashId,
      }).run(ClearFlash.make({ flashId }));
    },
    ClickedResend: ($, { id }) => {
      const turno = $.model.turnos.find((t) => t.id === id);
      const isBusy =
        turno === undefined ||
        isOpen(turno) ||
        turno.sends.some((s) =>
          s.recipients.some((r) => r.status === 'sending')
        );
      if (isBusy) return $.model;
      const send = {
        id: `${id}-send-${turno.sends.length}`,
        trigger: 'resend' as const,
        by: ADMIN_NAME,
        at: NOW + ($.model.flashId + 1) * 60_000,
        attachment: turno.pase + turno.manual > 0,
        recipients: (turno.sends[0]?.recipients ?? []).map((r) => ({
          ...r,
          status: 'sending' as const,
        })),
      };
      return $.evolve({
        turnos: (ts) =>
          ts.map((t) =>
            t.id === id ? { ...t, sends: [...t.sends, send] } : t
          ),
        flashId: (n) => n + 1,
      }).run(FinishResend.make({ id, sendId: send.id }));
    },
    SettledResend: ($, { id, sendId }) =>
      $.evolve({
        turnos: withStatus($.model, id, sendId, 'sending', 'sent'),
      }).run(FinishDelivery.make({ id, sendId })),
    SettledDelivery: ($, { id, sendId }) =>
      $.evolve({
        turnos: withStatus($.model, id, sendId, 'sent', 'delivered'),
      }),
    ClearedFlash: ($, { flashId }) =>
      flashId === $.model.flashId ? $.evolve({ flash: null }) : $.model,
    ToggledExpanded: ($, { id }) =>
      $.evolve({
        expanded: (ids) =>
          ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
      }),
    CycledVariant: ($, { delta }) => {
      const index = VARIANTS.findIndex(({ key }) => key === $.props.variant);
      const next =
        VARIANTS[
          (Math.max(0, index) + delta + VARIANTS.length) % VARIANTS.length
        ];
      if (next === undefined) return $.model;
      return $.evolve({ detailOpen: false }).run(
        AppNavigation.SandboxPrototypeTurnosAdmin.replace({
          search: { variant: next.key },
        }).pipe(Command.asNoop)
      );
    },
    PressedKey: ($) => $.model,
    ChangedDesktop: ($, { desktop }) => $.evolve({ desktop }),
  },
  subscriptions: () => [
    HtmlSubscription.shortcuts([
      { key: 'ArrowLeft', message: Msg.CycledVariant({ delta: -1 }) },
      { key: 'ArrowRight', message: Msg.CycledVariant({ delta: 1 }) },
    ]),
    HtmlSubscription.onMediaQuery('(min-width: 64rem)', (desktop) =>
      Msg.ChangedDesktop({ desktop })
    ),
  ],
  view: (h, model) => {
    const { variant, mobile } = h.props;
    const ctx: VariantContext = { model, mobile };
    const current = sections.find((s) => s.value === model.section);

    const content = (() => {
      if (model.section === 'home') return HomeSection(h, model);
      if (model.section !== 'turnos')
        return Placeholder(h, current?.label ?? '');
      if (variant === 'B') return VariantB(h, ctx);
      if (variant === 'C') return VariantC(h, ctx);
      return VariantA(h, ctx);
    })();

    const aside = h.aside.class(cls.aside).children(
      h.div
        .class('hidden px-5 pt-6 pb-8 lg:block')
        .children(BrandMark(h, { class: tw`text-sidebar-accent-foreground` })),
      h.nav
        .attr('aria-label', 'Navegación principal')
        .class(cls.tabList)
        .children(
          sections.map((s) =>
            h.button
              .attrs({
                type: 'button',
                'data-active': s.value === model.section ? '' : undefined,
                'aria-current': s.value === model.section ? 'page' : undefined,
                title: s.url,
              })
              .class(cls.tab)
              .on('click', Msg.SelectedSection({ value: s.value }))
              .children(
                h.span
                  .class(cls.tabIcon)
                  .children(Icon(h, s.icon, { class: tw`size-5` })),
                s.label
              )
          )
        ),
      h.div
        .class('mt-auto hidden p-3 lg:block')
        .children(
          h.p
            .class(
              'rounded-lg bg-sidebar-accent/60 px-3 py-2 text-xs text-sidebar-foreground/80'
            )
            .children(`URL al construir: ${current?.url ?? ''}`)
        )
    );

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
                h.h2(UNIT_NAME).class('truncate font-semibold'),
                h.p('Administrador').class('text-xs text-muted-foreground')
              ),
            Badge(h, {
              variant: 'outline',
              class: tw`hidden sm:inline-flex`,
            }).children(
              Icon(h, icons.Clock),
              'Reloj del prototipo: sáb 12 dic, 15:40'
            ),
            InitialsAvatar(h, { initials: 'AD', class: tw`size-9` })
          )
      );

    return h.div
      .class('flex min-h-dvh flex-col bg-background text-foreground')
      .children(
        aside,
        h.div
          .class('flex min-w-0 flex-1 flex-col lg:pl-64')
          .children(header, h.main.class(cls.main).children(content)),
        model.flash !== null &&
          h.div
            .attr('role', 'status')
            .class(
              cn(
                'fixed top-20 left-1/2 z-[70] flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-2 rounded-lg bg-foreground px-3 py-2 text-sm text-background shadow-lg'
              )
            )
            .children(
              Icon(h, icons.Download, { class: tw`size-4 shrink-0` }),
              h.span(model.flash).class('truncate')
            ),
        PrototypeSwitcher(h, {
          variants: VARIANTS,
          current: variant,
          onPrevious: Msg.CycledVariant({ delta: -1 }),
          onNext: Msg.CycledVariant({ delta: 1 }),
        })
      );
  },
});

export const TurnosPrototypePage = TurnosPrototypePageNoDeps.pipe(
  Component.provide([Router.Replace.layer])
);
