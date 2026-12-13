/** PROTOTYPE (throwaway): view parts the Turnos variants share. */
import type { Html } from 'effect/ui/html';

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

import { InitialsAvatar } from '#common/components/PageParts';

import { Msg } from './TurnosPrototypeMessage.ts';
import {
  type DeliveryStatus,
  type Turno,
  closedByLabel,
  dayLabel,
  deliveryLabel,
  durationOf,
  fmtDay,
  fmtDuration,
  fmtTime,
  isNoNews,
  isOpen,
  reportState,
  reportStateLabel,
  totalOf,
} from './turnosPrototypeData.ts';

type H = Html.H<Msg>;

export const initials = (name: string) =>
  name
    .split(' ')
    .slice(0, 2)
    .map((word) => word[0] ?? '')
    .join('')
    .toUpperCase();

export const PorteroAvatar = (
  h: H,
  t: Turno,
  options: { readonly class?: string } = {}
) =>
  h.span.class('relative shrink-0').children(
    InitialsAvatar(h, {
      initials: t.anonymized ? '?' : initials(t.portero),
      class: cn(
        t.anonymized && 'bg-muted text-muted-foreground',
        options.class
      ),
    }),
    isOpen(t) &&
      h.span
        .attr('aria-hidden', 'true')
        .class(
          'absolute -right-0.5 -bottom-0.5 size-3 rounded-full bg-success ring-2 ring-card'
        )
  );

/** «vie 12 dic · 05:58 → 14:06» or «… → en curso». */
export const rangeText = (t: Turno) =>
  `${dayLabel(t.startedAt)} · ${fmtTime(t.startedAt)} → ${
    t.endedAt === null
      ? 'en curso'
      : `${fmtTime(t.endedAt)}${dayLabel(t.endedAt) === dayLabel(t.startedAt) ? '' : ` (${fmtDay(t.endedAt)})`}`
  }`;

export const splitText = (t: Turno) => `${t.pase} Pase · ${t.manual} manual`;

export const OpenBadge = (h: H) =>
  Badge(h, { variant: 'success' }).children(
    h.span
      .attr('aria-hidden', 'true')
      .class('size-1.5 animate-pulse rounded-full bg-success'),
    'En curso'
  );

export const ClosedByBadge = (h: H, t: Turno) => {
  if (t.closedBy === null) return OpenBadge(h);
  const variant =
    t.closedBy === 'portero'
      ? 'secondary'
      : t.closedBy === 'automatic'
        ? 'warning'
        : 'destructive';
  const label =
    t.closedBy === 'portero'
      ? 'Por el Portero'
      : t.closedBy === 'automatic'
        ? 'Automático 16 h'
        : 'Por revocación';
  return Badge(h, { variant })
    .attr('title', closedByLabel[t.closedBy])
    .children(label);
};

const stateVariant = {
  pending: 'outline',
  sending: 'outline',
  sent: 'secondary',
  delivered: 'success',
  delayed: 'warning',
  bounced: 'destructive',
} as const;

export const ReportStateBadge = (h: H, t: Turno) => {
  const state = reportState(t);
  const noNews = isNoNews(t) && state === 'delivered';
  return Badge(h, { variant: stateVariant[state] }).children(
    state === 'sending' &&
      Icon(h, icons.LoaderCircle, { class: tw`animate-spin` }),
    noNews ? 'Sin novedades' : reportStateLabel[state]
  );
};

const DeliveryBadge = (h: H, status: DeliveryStatus) =>
  Badge(h, { variant: stateVariant[status] }).children(
    status === 'sending' &&
      Icon(h, icons.LoaderCircle, { class: tw`animate-spin` }),
    deliveryLabel[status]
  );

const isSending = (t: Turno) => reportState(t) === 'sending';

export const DownloadButton = (
  h: H,
  t: Turno,
  options: {
    readonly iconOnly?: boolean;
    readonly size?: 'sm' | 'default';
  } = {}
) =>
  Button(h, {
    variant: options.iconOnly ? 'ghost' : 'outline',
    size: options.iconOnly ? 'icon-sm' : (options.size ?? 'default'),
    disabled: isOpen(t),
  })
    .attrs({
      'aria-label': `Descargar ${t.fileName}`,
      title: isOpen(t) ? 'Disponible al cerrar el Turno' : t.fileName,
    })
    .on('click', Msg.ClickedDownload({ id: t.id }))
    .children(Icon(h, icons.Download), !options.iconOnly && 'Descargar XLSX');

export const ResendButton = (
  h: H,
  t: Turno,
  options: {
    readonly iconOnly?: boolean;
    readonly size?: 'sm' | 'default';
  } = {}
) =>
  Button(h, {
    variant: options.iconOnly ? 'ghost' : 'default',
    size: options.iconOnly ? 'icon-sm' : (options.size ?? 'default'),
    disabled: isOpen(t) || isSending(t),
  })
    .attrs({
      'aria-label': 'Reenviar el Reporte de turno a los Administradores',
      title: isOpen(t)
        ? 'Se envía al cerrar el Turno'
        : isSending(t)
          ? 'Hay un envío en curso'
          : 'Reenviar a todos los Administradores activos',
    })
    .on('click', Msg.ClickedResend({ id: t.id }))
    .children(
      Icon(h, isSending(t) ? icons.LoaderCircle : icons.Send, {
        class: isSending(t) ? tw`animate-spin` : undefined,
      }),
      !options.iconOnly && (isSending(t) ? 'Enviando…' : 'Reenviar')
    );

/** Total, Pase, manual and rechazos, plus the split by tipo de visita. */
export const MetricsGrid = (h: H, t: Turno) => {
  const total = totalOf(t);
  const tiles = [
    { label: 'Visitas', value: total, strong: true },
    { label: 'Con Pase', value: t.pase, strong: false },
    { label: 'Manual', value: t.manual, strong: false },
    { label: 'Rechazos', value: t.rejected, strong: false },
  ];
  const types = [
    { label: 'Temporal', value: t.temporal, class: tw`bg-primary` },
    { label: 'Evento', value: t.evento, class: tw`bg-navy` },
    { label: 'Servicio', value: t.servicio, class: tw`bg-warning` },
  ];
  return h.div
    .class('flex flex-col gap-3')
    .children(
      h.dl
        .class('grid grid-cols-4 gap-2')
        .children(
          tiles.map((tile) =>
            h.div
              .class(
                cn(
                  'flex flex-col gap-0.5 rounded-lg border px-3 py-2',
                  tile.strong && 'border-primary/30 bg-primary/5'
                )
              )
              .children(
                h
                  .dt(tile.label)
                  .class(
                    'text-[0.65rem] font-medium text-muted-foreground uppercase'
                  ),
                h.dd(String(tile.value)).class('text-xl font-bold tabular-nums')
              )
          )
        ),
      total > 0 &&
        h.div
          .class('flex flex-col gap-1.5')
          .children(
            h.div
              .class('flex h-2 overflow-hidden rounded-full bg-muted')
              .children(
                types.map((type) =>
                  h.span
                    .class(type.class)
                    .style({ width: `${(type.value / total) * 100}%` })
                )
              ),
            h.ul
              .class(
                'flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground'
              )
              .children(
                types.map((type) =>
                  h.li
                    .class('flex items-center gap-1.5')
                    .children(
                      h.span.class(cn('size-2 rounded-full', type.class)),
                      `${type.label} ${type.value}`
                    )
                )
              )
          )
    );
};

/** Portero, range, duration and how the Turno closed. */
export const TurnoMeta = (h: H, t: Turno) =>
  h.div
    .class('flex items-start gap-3')
    .children(
      PorteroAvatar(h, t, { class: tw`size-12 text-base` }),
      h.div
        .class('flex min-w-0 flex-1 flex-col gap-1')
        .children(
          h.p(t.portero).class('text-lg leading-tight font-semibold'),
          h.p(rangeText(t)).class('text-sm text-muted-foreground'),
          h.div
            .class(
              'flex flex-wrap items-center gap-2 text-xs text-muted-foreground'
            )
            .children(
              h.span
                .class('inline-flex items-center gap-1')
                .children(
                  Icon(h, icons.Clock, { class: tw`size-3.5` }),
                  fmtDuration(durationOf(t))
                ),
              ClosedByBadge(h, t)
            )
        )
    );

/** Download, Reenviar and the constancia of every send. */
export const ReportPanel = (h: H, t: Turno) => {
  const header = h.div
    .class('flex flex-col gap-1')
    .children(
      h.div
        .class('flex items-center justify-between gap-2')
        .children(
          h.h3('Reporte de turno').class('font-semibold'),
          ReportStateBadge(h, t)
        ),
      h
        .p(t.fileName)
        .class('truncate font-mono text-xs text-muted-foreground')
        .attr('title', t.fileName)
    );
  if (isOpen(t))
    return h.section
      .class('flex flex-col gap-3')
      .children(
        header,
        h
          .p(
            'El Reporte se genera al cerrar el Turno y se envía en ese momento a todos los Administradores activos.'
          )
          .class('rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground'),
        h.div
          .class('flex gap-2')
          .children(DownloadButton(h, t), ResendButton(h, t))
      );

  const sends = t.sends
    .slice()
    .reverse()
    .map((send) =>
      h.li
        .key(send.id)
        .class('flex flex-col gap-2 rounded-lg border p-3')
        .children(
          h.div
            .class('flex items-start gap-2')
            .children(
              h.span
                .class(
                  'grid size-7 shrink-0 place-items-center rounded-md bg-secondary text-primary'
                )
                .children(
                  Icon(
                    h,
                    send.trigger === 'close' ? icons.Mail : icons.RefreshCw,
                    { class: tw`size-3.5` }
                  )
                ),
              h.div
                .class('min-w-0 flex-1')
                .children(
                  h
                    .p(
                      send.trigger === 'close'
                        ? 'Envío automático al cerrar el Turno'
                        : `Reenvío por ${send.by ?? 'un Administrador'}`
                    )
                    .class('text-sm font-medium'),
                  h.p
                    .class(
                      'flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground'
                    )
                    .children(
                      `${fmtDay(send.at)} · ${fmtTime(send.at)}`,
                      h.span
                        .class('inline-flex items-center gap-1')
                        .children(
                          Icon(h, icons.Paperclip, { class: tw`size-3` }),
                          send.attachment
                            ? 'Con XLSX adjunto'
                            : 'Sin adjunto (sin novedades)'
                        )
                    )
                )
            ),
          h.ul
            .class('flex flex-col divide-y rounded-md bg-muted/40')
            .children(
              send.recipients.map((r) =>
                h.li
                  .class('flex items-center gap-2 px-2.5 py-1.5')
                  .children(
                    h.div
                      .class('min-w-0 flex-1')
                      .children(
                        h.p(r.name).class('truncate text-xs font-medium'),
                        h
                          .p(r.email)
                          .class('truncate text-[0.7rem] text-muted-foreground')
                      ),
                    DeliveryBadge(h, r.status)
                  )
              )
            ),
          send.recipients.some((r) => r.status === 'bounced') &&
            h
              .p(
                'Resend no pudo entregar el correo a un destinatario. Revisa la dirección en Membresías y reenvía.'
              )
              .class('text-xs text-destructive')
        )
    );

  return h.section
    .class('flex flex-col gap-3')
    .children(
      header,
      isNoNews(t) &&
        h.p
          .class(
            'flex items-start gap-2 rounded-lg bg-success/10 px-3 py-2 text-sm text-success'
          )
          .children(
            Icon(h, icons.CircleCheck, { class: tw`mt-0.5 size-4 shrink-0` }),
            'Sin novedades: el Turno cerró sin Visitas y el correo salió sin adjunto.'
          ),
      h.div
        .class('flex flex-wrap gap-2')
        .children(DownloadButton(h, t), ResendButton(h, t)),
      h
        .h4('Constancia de envíos')
        .class(
          'pt-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase'
        ),
      h.ol.class('flex flex-col gap-2').children(sends)
    );
};

/** Mockup «On-Duty Personnel»: the Turnos open right now. */
export const OnDutyCard = (h: H, turnos: ReadonlyArray<Turno>) => {
  const open = turnos.filter(isOpen);
  return Card(h, { class: tw`gap-0 pb-0` }).children(
    CardHeader(h, { class: tw`items-center border-b pb-4` }).children(
      CardTitle(h, { class: 'flex items-center gap-2' }).children(
        'En turno ahora',
        h.span
          .attr('aria-hidden', 'true')
          .class('size-2 animate-pulse rounded-full bg-success')
      ),
      CardAction(h).children(
        Badge(h, { variant: 'secondary' }).children(String(open.length))
      )
    ),
    open.length === 0
      ? h
          .p('Ningún Portero tiene un Turno abierto.')
          .class('px-6 py-6 text-sm text-muted-foreground')
      : h.ul.class('divide-y').children(
          open.map((t) =>
            h.li.key(t.id).children(
              h.button
                .attr('type', 'button')
                .class(
                  'flex w-full items-center gap-3 px-6 py-3.5 text-left hover:bg-muted/50'
                )
                .on('click', Msg.PickedTurno({ id: t.id }))
                .children(
                  PorteroAvatar(h, t),
                  h.div
                    .class('min-w-0 flex-1')
                    .children(
                      h.p(t.portero).class('truncate font-medium'),
                      h
                        .p(
                          `Desde ${fmtTime(t.startedAt)} · ${fmtDuration(durationOf(t))}`
                        )
                        .class('text-xs text-muted-foreground')
                    ),
                  h.div
                    .class('text-right')
                    .children(
                      h
                        .p(String(totalOf(t)))
                        .class('text-lg leading-none font-bold tabular-nums'),
                      h
                        .p('visitas')
                        .class('text-[0.65rem] text-muted-foreground')
                    )
                )
            )
          )
        )
  );
};

/** Mockup «Shift Reports»: the latest Reportes de turno. */
export const RecentReportsCard = (
  h: H,
  turnos: ReadonlyArray<Turno>,
  onSeeAll: Msg | null
) => {
  const closed = turnos.filter((t) => !isOpen(t)).slice(0, 4);
  return Card(h, { class: tw`gap-0 pb-0` }).children(
    CardHeader(h, { class: tw`items-center border-b pb-4` }).children(
      CardTitle(h).children('Reportes de turno'),
      CardAction(h).children(
        Icon(h, icons.FileSpreadsheet, { class: tw`size-5 text-primary` })
      )
    ),
    h.ul.class('flex flex-col gap-2 p-4').children(
      closed.map((t) =>
        h.li
          .key(t.id)
          .class('flex items-center gap-3 rounded-lg bg-muted/50 p-2.5')
          .children(
            h.button
              .attr('type', 'button')
              .class('flex min-w-0 flex-1 items-center gap-3 text-left')
              .on('click', Msg.PickedTurno({ id: t.id }))
              .children(
                h.span
                  .class(
                    'grid size-9 shrink-0 place-items-center rounded-md bg-success/12 text-success'
                  )
                  .children(
                    Icon(h, icons.FileSpreadsheet, { class: tw`size-4.5` })
                  ),
                h.span
                  .class('flex min-w-0 flex-col')
                  .children(
                    h
                      .span(`Turno de ${t.portero}`)
                      .class('truncate text-sm font-medium'),
                    h.span
                      .class(
                        'flex items-center gap-1.5 text-xs text-muted-foreground'
                      )
                      .children(
                        `${dayLabel(t.endedAt ?? t.startedAt)} · ${fmtTime(t.endedAt ?? t.startedAt)}`,
                        ReportStateBadge(h, t)
                      )
                  )
              ),
            DownloadButton(h, t, { iconOnly: true })
          )
      )
    ),
    onSeeAll !== null &&
      h.div.class('px-4 pb-4').children(
        Button(h, { variant: 'outline', class: tw`w-full` })
          .on('click', onSeeAll)
          .children('Ver todos los Turnos', Icon(h, icons.ArrowRight))
      )
  );
};
