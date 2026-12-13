/**
 * PROTOTYPE (throwaway) — Variant C «Línea de tiempo»: one day at a time.
 * A 30-day strip picks the day, a 24 h timeline shows each Portero's Turnos
 * (open ones run up to «ahora»), and the day's Reportes de turno read like
 * an inbox with inline Descargar / Reenviar and an expandable constancia.
 */
import type { Html } from 'effect/ui/html';

import {
  Badge,
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Icon,
  Input,
  cn,
  icons,
  tw,
} from '@repo/ui';

import { EmptyState } from '#common/components/PageParts';

import { Msg, type VariantContext } from './TurnosPrototypeMessage.ts';
import {
  NOW,
  TODAY,
  type Turno,
  dayKey,
  dayStart,
  fmtDay,
  fmtLongDay,
  fmtTime,
  isNoNews,
  isOpen,
  reportState,
  shiftDay,
  totalOf,
} from './turnosPrototypeData.ts';
import {
  DownloadButton,
  MetricsGrid,
  ReportPanel,
  ReportStateBadge,
  ResendButton,
  initials,
} from './turnosPrototypeParts.ts';

type H = Html.H<Msg>;
const DAY = 24 * 3_600_000;

const barTone = {
  pending: tw`bg-success/80 bg-[repeating-linear-gradient(135deg,transparent_0_6px,rgb(255_255_255/0.25)_6px_12px)]`,
  sending: tw`bg-primary/70`,
  sent: tw`bg-primary`,
  delivered: tw`bg-primary`,
  delayed: tw`bg-warning`,
  bounced: tw`bg-destructive`,
} as const;

const touches = (t: Turno, key: string) => {
  const from = dayStart(key);
  return t.startedAt < from + DAY && (t.endedAt ?? NOW) > from;
};

const DayStrip = (h: H, ctx: VariantContext) => {
  const days = Array.from({ length: 30 }, (_, i) => shiftDay(TODAY, i - 29));
  const totals = days.map((key) =>
    ctx.model.turnos
      .filter((t) => dayKey(t.startedAt) === key)
      .reduce((n, t) => n + totalOf(t), 0)
  );
  const max = Math.max(1, ...totals);
  return h.div.class('flex flex-col gap-2').children(
    h.div
      .class('flex items-center justify-between text-xs text-muted-foreground')
      .children(
        h.span('Últimos 30 días · visitas por día'),
        h.span('Elige un día')
      ),
    h.ol.class('flex h-16 items-end gap-0.5 sm:gap-1').children(
      days.map((key, i) => {
        const selected = key === ctx.model.day;
        const total = totals[i] ?? 0;
        return h.li
          .key(key)
          .class('flex h-full flex-1')
          .children(
            h.button
              .attrs({
                type: 'button',
                'aria-label': `${fmtDay(dayStart(key) + 12 * 3_600_000)}: ${total} visitas`,
                'aria-pressed': `${selected}`,
                title: `${fmtDay(dayStart(key) + 12 * 3_600_000)} · ${total} visitas`,
              })
              .class('group flex h-full w-full items-end rounded-sm')
              .on('click', Msg.ChangedDay({ value: key }))
              .children(
                h.span
                  .class(
                    cn(
                      'w-full rounded-sm transition-colors',
                      selected
                        ? 'bg-primary'
                        : 'bg-primary/25 group-hover:bg-primary/50'
                    )
                  )
                  .style({ height: `${Math.max(8, (total / max) * 100)}%` })
              )
          );
      })
    )
  );
};

const Timeline = (h: H, dayTurnos: ReadonlyArray<Turno>, day: string) => {
  const from = dayStart(day);
  const rows = [...new Set(dayTurnos.map((t) => t.portero))];
  const pct = (ms: number) =>
    `${Math.min(100, Math.max(0, ((ms - from) / DAY) * 100))}%`;
  const ticks = [0, 3, 6, 9, 12, 15, 18, 21, 24];
  const nowVisible = day === TODAY;
  return h.div.class('flex flex-col gap-2').children(
    h.div
      .class('relative ml-24 h-5 text-[0.65rem] text-muted-foreground sm:ml-36')
      .children(
        ticks.map((hour) =>
          h
            .span(`${String(hour).padStart(2, '0')}h`)
            .class('absolute -translate-x-1/2 tabular-nums')
            .style({ left: `${(hour / 24) * 100}%` })
        )
      ),
    h.ul.class('flex flex-col gap-2').children(
      rows.map((portero) => {
        const own = dayTurnos.filter((t) => t.portero === portero);
        return h.li
          .key(portero)
          .class('flex items-center gap-3')
          .children(
            h.div
              .class('flex w-21 shrink-0 items-center gap-2 sm:w-33')
              .children(
                h
                  .span(initials(portero))
                  .class(
                    'grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-[0.65rem] font-semibold text-primary'
                  ),
                h.span(portero).class('truncate text-xs font-medium')
              ),
            h.div.class('relative h-9 flex-1 rounded-md bg-muted/60').children(
              ticks
                .slice(1, -1)
                .map((hour) =>
                  h.span
                    .class('absolute inset-y-0 w-px bg-border')
                    .style({ left: `${(hour / 24) * 100}%` })
                ),
              own.map((t) => {
                const start = Math.max(t.startedAt, from);
                const end = Math.min(t.endedAt ?? NOW, from + DAY);
                return h.button
                  .attrs({
                    type: 'button',
                    title: `${t.portero}: ${fmtTime(t.startedAt)} → ${t.endedAt === null ? 'ahora' : fmtTime(t.endedAt)} · ${totalOf(t)} visitas`,
                  })
                  .class(
                    cn(
                      'absolute inset-y-1 flex items-center overflow-hidden rounded px-1.5 text-[0.65rem] font-semibold text-white shadow-sm ring-1 ring-black/5 hover:brightness-110',
                      barTone[reportState(t)],
                      isNoNews(t) && 'bg-muted-foreground/50'
                    )
                  )
                  .style({
                    left: pct(start),
                    width: `calc(${pct(end)} - ${pct(start)})`,
                  })
                  .on('click', Msg.ToggledExpanded({ id: t.id }))
                  .children(
                    h.span(String(totalOf(t))).class('truncate tabular-nums')
                  );
              })
            )
          );
      })
    ),
    nowVisible &&
      h.div.class('relative ml-24 h-4 sm:ml-36').children(
        h.span
          .class(
            'absolute -translate-x-1/2 rounded bg-success px-1 text-[0.6rem] font-semibold text-white'
          )
          .style({ left: pct(NOW) })
          .children(`ahora ${fmtTime(NOW)}`)
      ),
    h.ul
      .class(
        'mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground'
      )
      .children(
        [
          { label: 'Abierto', class: barTone.pending },
          { label: 'Reporte enviado', class: tw`bg-primary` },
          { label: 'Retrasado', class: tw`bg-warning` },
          { label: 'Rebotó', class: tw`bg-destructive` },
          { label: 'Sin novedades', class: tw`bg-muted-foreground/50` },
        ].map((item) =>
          h.li
            .class('flex items-center gap-1.5')
            .children(
              h.span.class(cn('h-2.5 w-4 rounded-sm', item.class)),
              item.label
            )
        )
      )
  );
};

const Inbox = (h: H, ctx: VariantContext, dayTurnos: ReadonlyArray<Turno>) =>
  h.ul.class('divide-y').children(
    dayTurnos.map((t) => {
      const expanded = ctx.model.expanded.includes(t.id);
      return h.li.key(t.id).children(
        h.div.class('flex items-center gap-3 px-4 py-3 sm:px-6').children(
          h.button
            .attrs({ type: 'button', 'aria-expanded': `${expanded}` })
            .class('flex min-w-0 flex-1 items-center gap-3 text-left')
            .on('click', Msg.ToggledExpanded({ id: t.id }))
            .children(
              h.span
                .class(
                  cn(
                    'grid size-10 shrink-0 place-items-center rounded-lg',
                    isOpen(t)
                      ? 'bg-success/12 text-success'
                      : 'bg-secondary text-primary'
                  )
                )
                .children(
                  Icon(h, isOpen(t) ? icons.Activity : icons.FileSpreadsheet, {
                    class: tw`size-5`,
                  })
                ),
              h.span
                .class('flex min-w-0 flex-1 flex-col')
                .children(
                  h.span
                    .class('flex items-center gap-2')
                    .children(
                      h
                        .span(`Turno de ${t.portero}`)
                        .class('truncate text-sm font-semibold'),
                      h
                        .span(`${totalOf(t)} visitas`)
                        .class('shrink-0 text-xs text-muted-foreground')
                    ),
                  h
                    .span(
                      `${fmtTime(t.startedAt)}${dayKey(t.startedAt) === ctx.model.day ? '' : ` (${fmtDay(t.startedAt)})`} → ${
                        t.endedAt === null
                          ? 'en curso'
                          : `${fmtTime(t.endedAt)}${dayKey(t.endedAt) === ctx.model.day ? '' : ` (${fmtDay(t.endedAt)})`}`
                      }`
                    )
                    .class('text-xs text-muted-foreground tabular-nums')
                ),
              h.span.class('hidden sm:block').children(ReportStateBadge(h, t)),
              Icon(h, expanded ? icons.ChevronUp : icons.ChevronDown, {
                class: tw`size-4 shrink-0 text-muted-foreground`,
              })
            ),
          h.div
            .class('flex shrink-0 items-center')
            .children(
              DownloadButton(h, t, { iconOnly: true }),
              ResendButton(h, t, { iconOnly: true })
            )
        ),
        expanded &&
          h.div
            .class('grid gap-6 bg-muted/30 px-4 py-4 sm:px-6 lg:grid-cols-2')
            .children(
              h.div
                .class('flex flex-col gap-3')
                .children(
                  h.span.class('sm:hidden').children(ReportStateBadge(h, t)),
                  MetricsGrid(h, t)
                ),
              ReportPanel(h, t)
            )
      );
    })
  );

export const VariantC = (h: H, ctx: VariantContext) => {
  const { model } = ctx;
  const day = model.day;
  const dayTurnos = model.turnos
    .filter((t) => touches(t, day))
    .slice()
    .sort((a, b) => a.startedAt - b.startedAt);
  const visits = dayTurnos
    .filter((t) => dayKey(t.startedAt) === day)
    .reduce((n, t) => n + totalOf(t), 0);
  const bounced = dayTurnos.filter((t) => reportState(t) === 'bounced').length;
  const label = fmtLongDay(dayStart(day) + 12 * 3_600_000);

  return h.div.class('flex flex-col gap-6').children(
    h.header
      .class('flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between')
      .children(
        h.div
          .class('flex flex-col gap-1')
          .children(
            h
              .p('Panel del Administrador')
              .class(
                'text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase'
              ),
            h
              .h1('Turnos')
              .class('text-2xl font-semibold tracking-tight sm:text-3xl')
          ),
        h.div.class('flex items-center gap-1').children(
          Button(h, { variant: 'outline', size: 'icon' })
            .attr('aria-label', 'Día anterior')
            .on('click', Msg.SteppedDay({ delta: -1 }))
            .children(Icon(h, icons.ChevronLeft)),
          Input(h, { class: tw`w-40` })
            .attrs({ type: 'date', max: TODAY, 'aria-label': 'Día' })
            .value(day)
            .on('input', ({ value }) =>
              Msg.ChangedDay({ value: value === '' ? TODAY : value })
            ),
          Button(h, {
            variant: 'outline',
            size: 'icon',
            disabled: day === TODAY,
          })
            .attr('aria-label', 'Día siguiente')
            .on('click', Msg.SteppedDay({ delta: 1 }))
            .children(Icon(h, icons.ChevronRight)),
          day !== TODAY &&
            Button(h, { variant: 'ghost' })
              .on('click', Msg.ChangedDay({ value: TODAY }))
              .children('Hoy')
        )
      ),
    Card(h, { class: tw`gap-5` }).children(
      CardHeader(h).children(
        CardTitle(h, {
          class: 'text-lg font-semibold first-letter:uppercase',
        }).children(day === TODAY ? `Hoy, ${label}` : label),
        CardDescription(h, { class: 'flex flex-wrap gap-2 pt-1' }).children(
          Badge(h, { variant: 'secondary' }).children(
            `${dayTurnos.length} Turnos`
          ),
          Badge(h, { variant: 'secondary' }).children(`${visits} visitas`),
          dayTurnos.some(isOpen) &&
            Badge(h, { variant: 'success' }).children(
              `${dayTurnos.filter(isOpen).length} abiertos`
            ),
          bounced > 0 &&
            Badge(h, { variant: 'destructive' }).children(
              `${bounced} reporte rebotó`
            )
        )
      ),
      h.div
        .class('flex flex-col gap-6 px-4 sm:px-6')
        .children(
          DayStrip(h, ctx),
          dayTurnos.length === 0
            ? EmptyState(h, {
                icon: icons.CalendarDays,
                title: 'Nadie abrió un Turno este día',
              })
            : Timeline(h, dayTurnos, day)
        )
    ),
    Card(h, { class: tw`gap-0 pb-0` }).children(
      CardHeader(h, { class: tw`border-b pb-4` }).children(
        CardTitle(h, {
          class: 'flex items-center gap-2 font-semibold',
        }).children(
          Icon(h, icons.Inbox, { class: tw`size-4.5 text-primary` }),
          'Reportes de turno del día'
        ),
        CardDescription(h).children(
          'Cada Turno cerrado envía su Reporte a todos los Administradores activos.'
        )
      ),
      dayTurnos.length === 0
        ? h
            .p('Sin Reportes este día.')
            .class('px-6 py-6 text-sm text-muted-foreground')
        : Inbox(h, ctx, dayTurnos)
    )
  );
};
