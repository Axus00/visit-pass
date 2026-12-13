/**
 * PROTOTYPE (throwaway) — Variant B «Lista y detalle»: a master–detail
 * reading of the Turnos. The list groups by day with «Abiertos ahora» pinned
 * on top; the detail (metrics plus the Reporte de turno and its constancia)
 * sits beside it on desktop and replaces it on a phone.
 */
import type { Html } from 'effect/ui/html';

import {
  Button,
  Card,
  Icon,
  Input,
  cn,
  icons,
  toggleVariants,
  tw,
} from '@repo/ui';

import { OptionSelect } from '#common/components/OptionSelect';
import { EmptyState } from '#common/components/PageParts';

import { Msg, type VariantContext } from './TurnosPrototypeMessage.ts';
import {
  PERIODS,
  type Turno,
  dayKey,
  dayLabel,
  durationOf,
  filterTurnos,
  fmtDuration,
  fmtLongDay,
  fmtTime,
  isNoNews,
  isOpen,
  porteros,
  reportState,
  reportStateLabel,
  totalOf,
} from './turnosPrototypeData.ts';
import {
  MetricsGrid,
  PorteroAvatar,
  ReportPanel,
  TurnoMeta,
  splitText,
} from './turnosPrototypeParts.ts';

type H = Html.H<Msg>;

const stateDot = {
  pending: tw`bg-muted-foreground/40`,
  sending: tw`animate-pulse bg-primary`,
  sent: tw`bg-primary`,
  delivered: tw`bg-success`,
  delayed: tw`bg-warning`,
  bounced: tw`bg-destructive`,
} as const;

const Row = (h: H, t: Turno, selected: boolean) =>
  h.li.key(t.id).children(
    h.button
      .attrs({ type: 'button', 'aria-current': selected ? 'true' : undefined })
      .class(
        cn(
          'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-muted',
          selected && 'bg-secondary ring-1 ring-primary/30 hover:bg-secondary'
        )
      )
      .on('click', Msg.PickedTurno({ id: t.id }))
      .children(
        PorteroAvatar(h, t, { class: tw`size-9` }),
        h.div
          .class('min-w-0 flex-1')
          .children(
            h.p(t.portero).class('truncate text-sm font-medium'),
            h
              .p(
                `${fmtTime(t.startedAt)} → ${t.endedAt === null ? 'ahora' : fmtTime(t.endedAt)} · ${fmtDuration(durationOf(t))}`
              )
              .class('text-xs text-muted-foreground tabular-nums')
          ),
        h.div.class('flex flex-col items-end gap-1').children(
          h.span(String(totalOf(t))).class('text-sm font-bold tabular-nums'),
          h.span
            .attrs({
              title: isNoNews(t)
                ? 'Sin novedades'
                : `Reporte: ${reportStateLabel[reportState(t)]}`,
            })
            .class(cn('size-2 rounded-full', stateDot[reportState(t)]))
        )
      )
  );

const Toolbar = (h: H, ctx: VariantContext) =>
  h.div.class('flex flex-col gap-3 lg:flex-row lg:items-end').children(
    h.div.class('min-w-56').children(
      OptionSelect(h, {
        key: 'portero',
        props: {
          label: 'Portero',
          hideLabel: true,
          value: ctx.model.portero,
          options: [
            { value: 'all', label: 'Todos los Porteros' },
            ...porteros.map((p) => ({ value: p, label: p })),
          ],
        },
        onEmit: { Picked: ({ value }) => Msg.PickedPortero({ value }) },
      })
    ),
    h.div
      .attrs({ role: 'group', 'aria-label': 'Período' })
      .class('inline-flex w-fit rounded-md border p-0.5')
      .children(
        PERIODS.map((p) =>
          h.button
            .attrs({
              type: 'button',
              'aria-pressed': `${ctx.model.date === '' && ctx.model.period === p.value}`,
            })
            .class(cn(toggleVariants({ size: 'sm' }), 'px-3'))
            .on('click', Msg.PickedPeriod({ value: p.value }))
            .children(`${p.value} días`)
        )
      ),
    h.div.class('flex items-center gap-1').children(
      Input(h, { class: tw`w-40` })
        .attrs({ type: 'date', max: '2026-12-12', 'aria-label': 'Fecha' })
        .value(ctx.model.date)
        .on('input', ({ value }) => Msg.ChangedDate({ value })),
      ctx.model.date !== '' &&
        Button(h, { variant: 'ghost', size: 'icon-sm' })
          .attr('aria-label', 'Quitar la fecha')
          .on('click', Msg.ChangedDate({ value: '' }))
          .children(Icon(h, icons.X))
    )
  );

const MasterList = (
  h: H,
  rows: ReadonlyArray<Turno>,
  selectedId: string | null
) => {
  const open = rows.filter(isOpen);
  const closed = rows.filter((t) => !isOpen(t));
  const days = [
    ...new Set(closed.map((t) => dayKey(t.endedAt ?? t.startedAt))),
  ];
  return h.div.class('flex flex-col gap-4').children(
    open.length > 0 &&
      h.section
        .class('flex flex-col gap-1')
        .children(
          h.h3
            .class(
              'flex items-center gap-2 px-3 text-xs font-semibold tracking-wide text-success uppercase'
            )
            .children(
              h.span.class('size-2 animate-pulse rounded-full bg-success'),
              'Abiertos ahora'
            ),
          h.ul
            .class('flex flex-col gap-0.5')
            .children(open.map((t) => Row(h, t, t.id === selectedId)))
        ),
    days.map((key) => {
      const ofDay = closed.filter(
        (t) => dayKey(t.endedAt ?? t.startedAt) === key
      );
      const first = ofDay[0];
      return h.section
        .key(key)
        .class('flex flex-col gap-1')
        .children(
          h.h3
            .class(
              'flex items-baseline justify-between px-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase'
            )
            .children(
              first === undefined
                ? key
                : dayLabel(first.endedAt ?? first.startedAt),
              h
                .span(`${ofDay.reduce((n, t) => n + totalOf(t), 0)} visitas`)
                .class('font-normal normal-case')
            ),
          h.ul
            .class('flex flex-col gap-0.5')
            .children(ofDay.map((t) => Row(h, t, t.id === selectedId)))
        );
    })
  );
};

const Detail = (h: H, t: Turno, ctx: VariantContext) =>
  h.div.class('flex flex-col gap-6').children(
    ctx.mobile &&
      Button(h, { variant: 'ghost', class: tw`-ml-2 w-fit` })
        .on('click', Msg.ClosedDetail())
        .children(Icon(h, icons.ArrowLeft), 'Turnos'),
    h.div
      .class(
        'flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between'
      )
      .children(TurnoMeta(h, t)),
    h.div
      .class('grid gap-6 2xl:grid-cols-2')
      .children(
        h.section
          .class('flex flex-col gap-3')
          .children(
            h.h3('Visitas del Turno').class('font-semibold'),
            MetricsGrid(h, t),
            h
              .p(
                `${splitText(t)}. Las Visitas se deducen por la hora: Ingresos y Salidas de ${t.portero} entre ${fmtTime(t.startedAt)} y ${t.endedAt === null ? 'ahora' : fmtTime(t.endedAt)} del ${fmtLongDay(t.startedAt)}.`
              )
              .class('text-xs text-muted-foreground')
          ),
        ReportPanel(h, t)
      )
  );

export const VariantB = (h: H, ctx: VariantContext) => {
  const { model, mobile } = ctx;
  const rows = filterTurnos(model.turnos, model);
  const selected =
    model.turnos.find((t) => t.id === model.selectedId) ??
    (mobile ? undefined : rows[0]);
  const showDetailOnly = mobile && model.detailOpen && selected !== undefined;

  if (showDetailOnly) return Detail(h, selected, ctx);

  const list =
    rows.length === 0
      ? EmptyState(h, {
          icon: icons.History,
          title: 'No hay Turnos con estos filtros',
          class: tw`m-2`,
        })
      : MasterList(h, rows, selected?.id ?? null);

  return h.div
    .class('flex flex-col gap-5')
    .children(
      h.header
        .class('flex flex-col gap-4')
        .children(
          h.div
            .class('flex items-end justify-between gap-3')
            .children(
              h.div.children(
                h
                  .p('Panel del Administrador')
                  .class(
                    'text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase'
                  ),
                h
                  .h1('Turnos')
                  .class('text-2xl font-semibold tracking-tight sm:text-3xl')
              ),
              h
                .p(`${rows.length} Turnos`)
                .class('text-sm text-muted-foreground')
            ),
          Toolbar(h, ctx)
        ),
      mobile
        ? Card(h, { class: tw`gap-0 p-2` }).children(list)
        : h.div
            .class('grid items-start gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]')
            .children(
              Card(h, {
                class: tw`sticky top-20 max-h-[calc(100dvh-7rem)] gap-0 overflow-y-auto p-2`,
              }).children(list),
              Card(h, { class: tw`p-6` }).children(
                selected === undefined
                  ? EmptyState(h, {
                      icon: icons.History,
                      title: 'Elige un Turno',
                    })
                  : Detail(h, selected, ctx)
              )
            )
    );
};
