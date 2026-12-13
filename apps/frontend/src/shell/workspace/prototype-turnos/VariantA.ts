/**
 * PROTOTYPE (throwaway) — Variant A «Tabla del mockup»: the web mockup's
 * dashboard turned into the Turnos section. Stat cards, a «Registro de
 * Turnos» table with filters and pagination, and the mockup's right rail
 * («En turno ahora», «Reportes de turno»). A row opens the Turno in a sheet.
 */
import type { Html } from 'effect/ui/html';
import { Dialog } from 'effect/ui/kit';

import {
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  Icon,
  Input,
  Label,
  cn,
  icons,
  sheetClasses,
  tw,
} from '@repo/ui';

import { OptionSelect } from '#common/components/OptionSelect';
import { EmptyState, PageHeader, StatCard } from '#common/components/PageParts';

import { Msg, type VariantContext } from './TurnosPrototypeMessage.ts';
import {
  PERIODS,
  type Turno,
  dayLabel,
  durationOf,
  filterTurnos,
  fmtDuration,
  fmtTime,
  isOpen,
  porteros,
  reportState,
  totalOf,
} from './turnosPrototypeData.ts';
import {
  ClosedByBadge,
  DownloadButton,
  MetricsGrid,
  OnDutyCard,
  PorteroAvatar,
  RecentReportsCard,
  ReportPanel,
  ReportStateBadge,
  TurnoMeta,
  splitText,
} from './turnosPrototypeParts.ts';

type H = Html.H<Msg>;
const PAGE_SIZE = 10;

export const Filters = (h: H, ctx: VariantContext) => {
  const { model } = ctx;
  return h.div.class('grid gap-3 sm:grid-cols-3').children(
    OptionSelect(h, {
      key: 'portero',
      props: {
        label: 'Portero',
        value: model.portero,
        options: [
          { value: 'all', label: 'Todos los Porteros' },
          ...porteros.map((p) => ({ value: p, label: p })),
        ],
      },
      onEmit: { Picked: ({ value }) => Msg.PickedPortero({ value }) },
    }),
    OptionSelect(h, {
      key: 'period',
      props: {
        label: 'Período',
        value: model.period,
        options: PERIODS.map((p) => ({ value: p.value, label: p.label })),
        disabled: model.date !== '',
      },
      onEmit: { Picked: ({ value }) => Msg.PickedPeriod({ value }) },
    }),
    h.div.class('flex flex-col gap-1.5').children(
      Label(h).attr('for', 'turnos-date').children('Fecha'),
      h.div.class('flex gap-1').children(
        Input(h)
          .attrs({ id: 'turnos-date', type: 'date', max: '2026-12-12' })
          .value(model.date)
          .on('input', ({ value }) => Msg.ChangedDate({ value })),
        model.date !== '' &&
          Button(h, { variant: 'ghost', size: 'icon' })
            .attr('aria-label', 'Quitar la fecha')
            .on('click', Msg.ChangedDate({ value: '' }))
            .children(Icon(h, icons.X))
      )
    )
  );
};

const DetailSheet = (h: H, ctx: VariantContext, turno: Turno | undefined) =>
  Dialog(h, {
    key: 'turno-detail',
    props: { open: ctx.model.detailOpen && turno !== undefined },
    onEmit: (event) =>
      event._tag === 'RequestedClose' ? Msg.ClosedDetail() : undefined,
    view: (dialog) => {
      const portal = dialog.portal(h.div);
      if (portal === undefined || turno === undefined)
        return h.div.class('contents');
      const side = ctx.mobile ? 'bottom' : 'right';
      return h.div.class('contents').children(
        portal.children(
          dialog
            .backdrop(h.div)
            ?.attr('data-slot', 'sheet-overlay')
            .class(sheetClasses.backdrop),
          dialog
            .popup(h.div)
            .attrs({ 'data-slot': 'sheet-content', 'data-side': side })
            .class(
              cn(
                sheetClasses.popup,
                'gap-0 data-[side=right]:w-full data-[side=right]:sm:max-w-lg',
                ctx.mobile && 'max-h-[calc(100dvh-2.5rem)] rounded-t-2xl'
              )
            )
            .children(
              h.div
                .class(cn(sheetClasses.header, 'border-b pr-14'))
                .children(
                  dialog
                    .title(h.h2)
                    .class(sheetClasses.title)
                    .children('Turno y Reporte de turno'),
                  dialog
                    .description(h.p)
                    .class(sheetClasses.description)
                    .children(
                      'Solo consulta: el Portero abre y cierra sus Turnos.'
                    )
                ),
              h.div
                .class(
                  'flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4 pb-[calc(2rem+env(safe-area-inset-bottom))]'
                )
                .children(
                  TurnoMeta(h, turno),
                  MetricsGrid(h, turno),
                  ReportPanel(h, turno)
                ),
              dialog
                .close(
                  Button(h, {
                    variant: 'ghost',
                    size: 'icon-sm',
                    class: sheetClasses.close,
                  })
                )
                .children(Icon(h, icons.X), h.span('Cerrar').class('sr-only'))
            )
        )
      );
    },
  });

const TableView = (h: H, rows: ReadonlyArray<Turno>) =>
  h.div.class('overflow-x-auto').children(
    h.table.class('w-full text-sm').children(
      h.thead.children(
        h.tr
          .class(
            'border-b text-left text-[0.7rem] font-semibold tracking-wider text-primary uppercase'
          )
          .children(
            [
              'Portero',
              'Horario',
              'Duración',
              'Visitas',
              'Cierre',
              'Reporte',
              '',
            ].map((label) =>
              h.th(label).class('px-3 py-3 whitespace-nowrap first:pl-6')
            )
          )
      ),
      h.tbody.class('divide-y').children(
        rows.map((t) =>
          h.tr
            .key(t.id)
            .class(cn('hover:bg-muted/50', isOpen(t) && 'bg-success/5'))
            .children(
              h.td.class('py-3 pr-4 pl-6').children(
                h.div.class('flex items-center gap-3').children(
                  PorteroAvatar(h, t, { class: tw`size-9` }),
                  h.button
                    .attr('type', 'button')
                    .class(
                      'text-left font-medium whitespace-nowrap hover:underline'
                    )
                    .on('click', Msg.PickedTurno({ id: t.id }))
                    .children(t.portero)
                )
              ),
              h.td
                .class('px-3 py-3 whitespace-nowrap')
                .children(
                  h
                    .p(
                      `${fmtTime(t.startedAt)} → ${t.endedAt === null ? 'ahora' : fmtTime(t.endedAt)}`
                    )
                    .class('font-mono'),
                  h
                    .p(dayLabel(t.startedAt))
                    .class('text-xs text-muted-foreground')
                ),
              h.td
                .class('px-3 py-3 whitespace-nowrap tabular-nums')
                .children(fmtDuration(durationOf(t))),
              h.td
                .class('px-3 py-3 whitespace-nowrap')
                .children(
                  h.p(String(totalOf(t))).class('font-semibold tabular-nums'),
                  h.p(splitText(t)).class('text-xs text-muted-foreground')
                ),
              h.td.class('px-3 py-3').children(ClosedByBadge(h, t)),
              h.td.class('px-3 py-3').children(ReportStateBadge(h, t)),
              h.td
                .class('px-3 py-3 pr-4 text-right whitespace-nowrap')
                .children(
                  DownloadButton(h, t, { iconOnly: true }),
                  Button(h, { variant: 'ghost', size: 'icon-sm' })
                    .attr('aria-label', `Ver el Turno de ${t.portero}`)
                    .on('click', Msg.PickedTurno({ id: t.id }))
                    .children(Icon(h, icons.ChevronRight))
                )
            )
        )
      )
    )
  );

const ListView = (h: H, rows: ReadonlyArray<Turno>) =>
  h.ul.class('divide-y').children(
    rows.map((t) =>
      h.li.key(t.id).children(
        h.button
          .attr('type', 'button')
          .class(
            'flex w-full items-start gap-3 px-4 py-3.5 text-left hover:bg-muted/50'
          )
          .on('click', Msg.PickedTurno({ id: t.id }))
          .children(
            PorteroAvatar(h, t),
            h.div
              .class('min-w-0 flex-1')
              .children(
                h.div
                  .class('flex items-center justify-between gap-2')
                  .children(
                    h.p(t.portero).class('truncate font-medium'),
                    h
                      .span(String(totalOf(t)))
                      .class('text-lg leading-none font-bold tabular-nums')
                  ),
                h
                  .p(
                    `${dayLabel(t.startedAt)} · ${fmtTime(t.startedAt)} → ${t.endedAt === null ? 'en curso' : fmtTime(t.endedAt)} · ${fmtDuration(durationOf(t))}`
                  )
                  .class('text-xs text-muted-foreground'),
                h.div
                  .class('mt-1.5 flex flex-wrap items-center gap-1.5')
                  .children(
                    ClosedByBadge(h, t),
                    ReportStateBadge(h, t),
                    h.span(splitText(t)).class('text-xs text-muted-foreground')
                  )
              )
          )
      )
    )
  );

export const VariantA = (h: H, ctx: VariantContext) => {
  const { model, mobile } = ctx;
  const rows = filterTurnos(model.turnos, model);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(model.page, pages - 1);
  const visible = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const selected = model.turnos.find((t) => t.id === model.selectedId);
  const closedRows = rows.filter((t) => !isOpen(t));
  const stats = [
    {
      label: 'En turno ahora',
      value: model.turnos.filter(isOpen).length,
      icon: icons.Activity,
      tone: 'primary' as const,
    },
    {
      label: 'Turnos en el período',
      value: rows.length,
      icon: icons.History,
      tone: 'navy' as const,
    },
    {
      label: 'Visitas en el período',
      value: rows.reduce((n, t) => n + totalOf(t), 0),
      icon: icons.Users,
    },
    {
      label: 'Reportes que rebotaron',
      value: closedRows.filter((t) => reportState(t) === 'bounced').length,
      icon: icons.TriangleAlert,
    },
  ];

  const pager = h.div
    .class('flex items-center justify-between gap-3 border-t px-4 py-3 sm:px-6')
    .children(
      h
        .p(
          rows.length === 0
            ? 'Sin resultados'
            : `Mostrando ${page * PAGE_SIZE + 1}–${page * PAGE_SIZE + visible.length} de ${rows.length} Turnos`
        )
        .class('text-sm text-muted-foreground'),
      h.div.class('flex items-center gap-1').children(
        Button(h, { variant: 'outline', size: 'icon-sm', disabled: page === 0 })
          .attr('aria-label', 'Página anterior')
          .on('click', Msg.ChangedPage({ page: page - 1 }))
          .children(Icon(h, icons.ChevronLeft)),
        !mobile &&
          Array.from({ length: Math.min(pages, 5) }, (_, i) =>
            Button(h, {
              variant: i === page ? 'default' : 'outline',
              size: 'icon-sm',
            })
              .on('click', Msg.ChangedPage({ page: i }))
              .children(String(i + 1))
          ),
        Button(h, {
          variant: 'outline',
          size: 'icon-sm',
          disabled: page >= pages - 1,
        })
          .attr('aria-label', 'Página siguiente')
          .on('click', Msg.ChangedPage({ page: page + 1 }))
          .children(Icon(h, icons.ChevronRight))
      )
    );

  return h.div.class('flex flex-col gap-6').children(
    PageHeader(h, {
      eyebrow: 'Panel del Administrador',
      title: 'Turnos',
      description: [
        'Consulta los Turnos de los Porteros y descarga o reenvía sus Reportes de turno.',
      ],
    }),
    h.section
      .attr('aria-label', 'Resumen de Turnos')
      .class('grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4')
      .children(stats.map((tile) => StatCard(h, tile))),
    h.div.class('grid items-start gap-6 2xl:grid-cols-3').children(
      Card(h, { class: tw`gap-0 pb-0 2xl:col-span-2` }).children(
        CardHeader(h, { class: tw`gap-4 border-b pb-5` }).children(
          h.div.children(
            CardTitle(h, { class: 'text-lg font-semibold' }).children(
              'Registro de Turnos'
            ),
            CardDescription(h).children(
              model.date === ''
                ? `Abiertos primero, luego del más reciente al más antiguo.`
                : `Turnos que tocan el ${model.date}.`
            )
          ),
          Filters(h, ctx)
        ),
        visible.length === 0
          ? EmptyState(h, {
              icon: icons.History,
              title: 'No hay Turnos con estos filtros',
              description: 'Cambia el Portero, el período o la fecha.',
              class: tw`m-4`,
            })
          : mobile
            ? ListView(h, visible)
            : TableView(h, visible),
        pager
      ),
      h.div
        .class('grid items-start gap-6 md:grid-cols-2 2xl:grid-cols-1')
        .children(
          OnDutyCard(h, model.turnos),
          RecentReportsCard(h, model.turnos, null)
        )
    ),
    DetailSheet(h, ctx, selected)
  );
};
