/**
 * PROTOTYPE (throwaway): in-memory Turnos and Reportes de turno for
 * `/sandbox/prototype-turnos-admin`. Nothing here reaches the backend.
 */
import { Schema } from 'effect';

export const DeliveryStatus = Schema.Literals([
  'sending',
  'sent',
  'delivered',
  'delayed',
  'bounced',
]);
export type DeliveryStatus = typeof DeliveryStatus.Type;

export const Recipient = Schema.Struct({
  name: Schema.String,
  email: Schema.String,
  status: DeliveryStatus,
});
export type Recipient = typeof Recipient.Type;

export const ReportSend = Schema.Struct({
  id: Schema.String,
  trigger: Schema.Literals(['close', 'resend']),
  by: Schema.NullOr(Schema.String),
  at: Schema.Finite,
  attachment: Schema.Boolean,
  recipients: Schema.Array(Recipient),
});
export type ReportSend = typeof ReportSend.Type;

export const ClosedBy = Schema.Literals(['portero', 'automatic', 'revocation']);
export type ClosedBy = typeof ClosedBy.Type;

export const Turno = Schema.Struct({
  id: Schema.String,
  portero: Schema.String,
  anonymized: Schema.Boolean,
  startedAt: Schema.Finite,
  endedAt: Schema.NullOr(Schema.Finite),
  closedBy: Schema.NullOr(ClosedBy),
  pase: Schema.Finite,
  manual: Schema.Finite,
  rejected: Schema.Finite,
  temporal: Schema.Finite,
  evento: Schema.Finite,
  servicio: Schema.Finite,
  fileName: Schema.String,
  sends: Schema.Array(ReportSend),
});
export type Turno = typeof Turno.Type;

export const UNIT_NAME = 'Conjunto Demo';
export const ADMIN_NAME = 'Agent Demo';
const TZ = 'America/Bogota';
const HOUR = 3_600_000;
const MINUTE = 60_000;

/** The prototype's frozen clock: sábado 12 de diciembre de 2026, 15:40 en Bogotá. */
export const NOW = Date.parse('2026-12-12T15:40:00-05:00');

const administrators = [
  { name: 'Agent Demo', email: 'agent@example.org' },
  { name: 'Carolina Gómez', email: 'carolina.gomez@example.org' },
];

const slug = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

export const dayKey = (ms: number) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(ms);

/** Start of the Bogotá day `key` (UTC-5, no DST). */
export const dayStart = (key: string) => Date.parse(`${key}T00:00:00-05:00`);

export const shiftDay = (key: string, delta: number) =>
  dayKey(dayStart(key) + delta * 24 * HOUR + 12 * HOUR);

export const TODAY = dayKey(NOW);

export const fmtTime = (ms: number) =>
  new Intl.DateTimeFormat('es-CO', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(ms);

export const fmtDay = (ms: number) =>
  new Intl.DateTimeFormat('es-CO', {
    timeZone: TZ,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
    .format(ms)
    .replaceAll('.', '');

export const fmtLongDay = (ms: number) =>
  new Intl.DateTimeFormat('es-CO', {
    timeZone: TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(ms);

/** «Hoy», «Ayer» or the short date. */
export const dayLabel = (ms: number) => {
  const key = dayKey(ms);
  if (key === TODAY) return 'Hoy';
  if (key === shiftDay(TODAY, -1)) return 'Ayer';
  return fmtDay(ms);
};

export const fmtDuration = (ms: number) => {
  const minutes = Math.max(0, Math.round(ms / MINUTE));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? `${m} min` : `${h} h ${String(m).padStart(2, '0')} min`;
};

export const totalOf = (t: Turno) => t.pase + t.manual;
export const isOpen = (t: Turno) => t.endedAt === null;
export const durationOf = (t: Turno) => (t.endedAt ?? NOW) - t.startedAt;
export const isNoNews = (t: Turno) => !isOpen(t) && totalOf(t) === 0;

/** Seeded so every reload shows the same Turnos. */
const random = (() => {
  let seed = 48;
  return () => {
    seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
    return seed / 2_147_483_648;
  };
})();
const between = (min: number, max: number) =>
  Math.floor(min + random() * (max - min + 1));

const delivered = (
  overrides: Partial<Record<string, Recipient['status']>> = {}
) =>
  administrators.map((admin) => ({
    ...admin,
    status: overrides[admin.email] ?? ('delivered' as const),
  }));

interface Seed {
  readonly portero: string;
  readonly start: string;
  readonly end: string | null;
  readonly closedBy?: ClosedBy | undefined;
  readonly empty?: boolean;
  readonly anonymized?: boolean;
}

const seeds: ReadonlyArray<Seed> = [
  { portero: 'Elena Ríos', start: '2026-12-12T13:55', end: null },
  { portero: 'Marco Torres', start: '2026-12-12T05:58', end: null },
  {
    portero: 'Samuel Jaramillo',
    start: '2026-12-11T21:57',
    end: '2026-12-12T06:02',
  },
  {
    portero: 'Elena Ríos',
    start: '2026-12-11T13:58',
    end: '2026-12-11T22:04',
  },
  {
    portero: 'Marco Torres',
    start: '2026-12-11T06:01',
    end: '2026-12-11T14:06',
  },
  {
    portero: 'Samuel Jaramillo',
    start: '2026-12-10T22:00',
    end: '2026-12-11T06:05',
    empty: true,
  },
  {
    portero: 'Luisa Ortiz',
    start: '2026-12-10T06:00',
    end: '2026-12-10T22:00',
    closedBy: 'automatic',
  },
  {
    portero: 'Elena Ríos',
    start: '2026-12-10T14:03',
    end: '2026-12-10T22:01',
  },
];

// Three Turnos a day for the rest of the last 90 days.
const rotation = ['Marco Torres', 'Elena Ríos', 'Samuel Jaramillo'] as const;
const generated: ReadonlyArray<Seed> = Array.from({ length: 80 }, (_, i) => {
  const day = shiftDay('2026-12-10', -1 - Math.floor(i / 3));
  const next = shiftDay(day, 1);
  const slot = i % 3;
  const portero =
    i >= 30 && i < 33 && slot === 1
      ? 'Portero anonimizado'
      : (rotation[slot] ?? rotation[0]);
  const anonymized = portero === 'Portero anonimizado';
  const pad = (n: number) => String(n).padStart(2, '0');
  const jitter = between(0, 9);
  const times = [
    [`${day}T05:5${jitter}`, `${day}T14:0${jitter}`],
    [`${day}T13:5${jitter}`, `${day}T22:0${jitter}`],
    [`${day}T21:5${jitter}`, `${next}T06:${pad(jitter)}`],
  ] as const;
  const [start, end] = times[slot] ?? times[0];
  return {
    portero,
    start,
    end: anonymized && i === 31 ? `${day}T17:42` : end,
    closedBy: anonymized && i === 31 ? 'revocation' : undefined,
    anonymized,
    empty: i === 17,
  } satisfies Seed;
});

const build = (seed: Seed, index: number): Turno => {
  const startedAt = Date.parse(`${seed.start}:00-05:00`);
  const endedAt = seed.end === null ? null : Date.parse(`${seed.end}:00-05:00`);
  const night = Number(seed.start.slice(11, 13)) >= 21;
  const pase = seed.empty ? 0 : between(night ? 2 : 14, night ? 9 : 38);
  const manual = seed.empty ? 0 : between(1, night ? 4 : 12);
  const total = pase + manual;
  const evento = seed.empty ? 0 : Math.min(total, between(0, 4));
  const servicio = seed.empty ? 0 : Math.min(total - evento, between(1, 6));
  const sameDayIndex = seeds
    .slice(0, index)
    .filter(
      (s) =>
        s.portero === seed.portero &&
        s.start.slice(0, 10) === seed.start.slice(0, 10)
    ).length;
  const suffix = sameDayIndex > 0 ? `-${sameDayIndex + 1}` : '';
  const fileName = `reporte-${slug(UNIT_NAME)}-${seed.start.slice(0, 10)}-turno-${slug(seed.portero)}${suffix}.xlsx`;
  const id = `turno-${index}`;
  const closeSend = (status = delivered()): ReportSend => ({
    id: `${id}-send-0`,
    trigger: 'close',
    by: null,
    at: (endedAt ?? NOW) + 40_000,
    attachment: total > 0,
    recipients: status,
  });
  const sends = (() => {
    if (endedAt === null) return [];
    if (index === 2)
      return [
        closeSend(
          administrators.map((a) => ({ ...a, status: 'sent' as const }))
        ),
      ];
    if (index === 3)
      return [
        closeSend(delivered({ 'carolina.gomez@example.org': 'bounced' })),
        {
          id: `${id}-send-1`,
          trigger: 'resend' as const,
          by: 'Agent Demo',
          at: endedAt + 9 * HOUR,
          attachment: true,
          recipients: delivered({ 'carolina.gomez@example.org': 'bounced' }),
        },
      ];
    if (index === 4)
      return [closeSend(delivered({ 'agent@example.org': 'delayed' }))];
    if (index === 6)
      return [
        closeSend(delivered({ 'carolina.gomez@example.org': 'bounced' })),
      ];
    return [closeSend()];
  })();
  return {
    id,
    portero: seed.portero,
    anonymized: seed.anonymized ?? false,
    startedAt,
    endedAt,
    closedBy: endedAt === null ? null : (seed.closedBy ?? 'portero'),
    pase,
    manual,
    rejected: seed.empty ? 0 : between(0, 3),
    temporal: total - evento - servicio,
    evento,
    servicio,
    fileName,
    sends,
  };
};

export const initialTurnos: ReadonlyArray<Turno> = [...seeds, ...generated].map(
  build
);

export const porteros = [
  ...new Set(initialTurnos.filter((t) => !t.anonymized).map((t) => t.portero)),
].sort();

export const PERIODS = [
  { value: '7', label: 'Últimos 7 días' },
  { value: '30', label: 'Últimos 30 días' },
  { value: '90', label: 'Últimos 90 días' },
] as const;

export const administratorsList = administrators;

/** The Turnos the filters keep, open ones first, then newest first. */
export const filterTurnos = (
  turnos: ReadonlyArray<Turno>,
  filters: {
    readonly portero: string;
    readonly period: string;
    readonly date: string;
  }
) => {
  const days = Number(filters.period);
  const from = filters.date === '' ? NOW - days * 24 * HOUR : null;
  return turnos
    .filter((t) => filters.portero === 'all' || t.portero === filters.portero)
    .filter((t) =>
      from === null
        ? dayKey(t.startedAt) === filters.date ||
          (t.endedAt !== null && dayKey(t.endedAt) === filters.date)
        : (t.endedAt ?? NOW) >= from
    )
    .slice()
    .sort((a, b) => {
      const openFirst = Number(isOpen(b)) - Number(isOpen(a));
      return openFirst === 0 ? b.startedAt - a.startedAt : openFirst;
    });
};

export const lastSend = (t: Turno) => t.sends.at(-1);

/** The report's overall delivery state, from its latest send. */
export const reportState = (
  t: Turno
): 'pending' | 'sending' | 'sent' | 'delivered' | 'delayed' | 'bounced' => {
  if (isOpen(t)) return 'pending';
  const send = lastSend(t);
  if (send === undefined) return 'sent';
  const statuses = send.recipients.map((r) => r.status);
  if (statuses.includes('sending')) return 'sending';
  if (statuses.includes('bounced')) return 'bounced';
  if (statuses.includes('delayed')) return 'delayed';
  if (statuses.includes('sent')) return 'sent';
  return 'delivered';
};

export const deliveryLabel: Record<DeliveryStatus, string> = {
  sending: 'Enviando…',
  sent: 'Enviado',
  delivered: 'Entregado',
  delayed: 'Retrasado',
  bounced: 'Rebotado',
};

export const reportStateLabel = {
  pending: 'Al cerrar',
  sending: 'Enviando…',
  sent: 'Enviado',
  delivered: 'Entregado',
  delayed: 'Retrasado',
  bounced: 'Rebotó',
} as const;

export const closedByLabel: Record<ClosedBy, string> = {
  portero: 'Cerrado por el Portero',
  automatic: 'Cierre automático (16 h)',
  revocation: 'Cerrado al revocar la Membresía',
};

export const resendSend = (t: Turno, at: number): ReportSend => ({
  id: `${t.id}-send-${t.sends.length}`,
  trigger: 'resend',
  by: ADMIN_NAME,
  at,
  attachment: totalOf(t) > 0,
  recipients: administrators.map((a) => ({ ...a, status: 'sending' })),
});
