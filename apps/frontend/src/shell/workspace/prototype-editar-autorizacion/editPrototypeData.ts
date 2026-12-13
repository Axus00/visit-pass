/**
 * PROTOTYPE (throwaway): in-memory Autorizaciones of one Apartamento for
 * `/sandbox/prototype-editar-autorizacion`, the edit rules from #8, and the
 * texts the Residente reads when something can't be edited. Nothing here
 * reaches the backend.
 */
import { Schema } from 'effect';

export const VisitType = Schema.Literals(['temporal', 'evento', 'servicio']);
export type VisitType = typeof VisitType.Type;

export const Pass = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  document: Schema.String,
  code: Schema.String,
  cancelled: Schema.Boolean,
  sent: Schema.Boolean,
  /** `HH:MM` of the last Ingreso, `null` before the first one. */
  entryAt: Schema.NullOr(Schema.String),
  /** ISO day of the last Ingreso (Servicio enters on several days). */
  entryDay: Schema.NullOr(Schema.String),
  exitAt: Schema.NullOr(Schema.String),
});
export type Pass = typeof Pass.Type;

export const Authorization = Schema.Struct({
  id: Schema.String,
  type: VisitType,
  eventName: Schema.String,
  startDate: Schema.String,
  endDate: Schema.String,
  weekdays: Schema.Array(Schema.Finite),
  createdBy: Schema.String,
  cancelled: Schema.Boolean,
  passes: Schema.Array(Pass),
});
export type Authorization = typeof Authorization.Type;

export const GuestDraft = Schema.Struct({
  /** `null` for a guest added in this edit. */
  passId: Schema.NullOr(Schema.String),
  name: Schema.String,
  document: Schema.String,
});
export type GuestDraft = typeof GuestDraft.Type;

/** The edit in progress; every variant reads and writes the same draft. */
export const Draft = Schema.Struct({
  authId: Schema.String,
  /** Which part is being edited: `all` (A), a card (B) or an action (C). */
  part: Schema.String,
  startDate: Schema.String,
  endDate: Schema.String,
  weekdays: Schema.Array(Schema.Finite),
  eventName: Schema.String,
  name: Schema.String,
  document: Schema.String,
  guests: Schema.Array(GuestDraft),
  removed: Schema.Array(Schema.String),
  error: Schema.NullOr(Schema.String),
});
export type Draft = typeof Draft.Type;

export const APARTMENT = 'Torre 2 · 1104';
export const UNIT_NAME = 'Conjunto Torres del Parque';
export const RESIDENT = 'Paula Cárdenas';
/** The prototype's frozen clock: sábado 12 de diciembre de 2026, 15:40. */
export const TODAY = '2026-12-12';
export const NOW_TIME = '15:40';

export const TYPE_LABELS: Record<VisitType, string> = {
  temporal: 'Temporal',
  evento: 'Evento',
  servicio: 'Servicio',
};
/** Index = `getUTCDay()`. */
export const WEEKDAY_LETTERS = ['D', 'L', 'M', 'X', 'J', 'V', 'S'];
export const WEEKDAY_NAMES = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
export const FAVORITES = [
  { name: 'Rosa Martínez', document: '52890114', relation: 'Familiar' },
  { name: 'Camilo Vega', document: '', relation: 'Amigo' },
  { name: 'Daniela Ospina', document: '1020448812', relation: 'Amigo' },
];

const pass = (
  id: string,
  name: string,
  code: string,
  extra: Partial<Pass> = {}
): Pass => ({
  id,
  name,
  document: '',
  code,
  cancelled: false,
  sent: true,
  entryAt: null,
  entryDay: null,
  exitAt: null,
  ...extra,
});

export const initialAuthorizations: ReadonlyArray<Authorization> = [
  {
    id: 'a-rosa',
    type: 'temporal',
    eventName: '',
    startDate: '2026-12-12',
    endDate: '2026-12-12',
    weekdays: [],
    createdBy: 'Paula Cárdenas',
    cancelled: false,
    passes: [
      pass('p-rosa', 'Rosa Martínez', 'VP-482 913', { document: '52890114' }),
    ],
  },
  {
    id: 'a-julian',
    type: 'temporal',
    eventName: '',
    startDate: '2026-12-12',
    endDate: '2026-12-12',
    weekdays: [],
    createdBy: 'Andrés Cárdenas',
    cancelled: false,
    passes: [
      pass('p-julian', 'Julián Pardo', 'VP-105 377', {
        document: '80112093',
        entryAt: '10:45',
        entryDay: '2026-12-12',
      }),
    ],
  },
  {
    id: 'a-novena',
    type: 'evento',
    eventName: 'Novena de aguinaldos',
    startDate: '2026-12-12',
    endDate: '2026-12-12',
    weekdays: [],
    createdBy: 'Paula Cárdenas',
    cancelled: false,
    passes: [
      pass('p-n1', 'Luz Marina Ríos', 'VP-710 245', {
        entryAt: '14:10',
        entryDay: '2026-12-12',
      }),
      pass('p-n2', 'Hernán Ríos', 'VP-338 601', {
        entryAt: '14:12',
        entryDay: '2026-12-12',
        exitAt: '15:05',
      }),
      pass('p-n3', 'Camilo Vega', 'VP-904 118'),
      pass('p-n4', 'Sara Lucía Peña', 'VP-226 590'),
      pass('p-n5', 'Tomás Peña', 'VP-561 042', { sent: false }),
    ],
  },
  {
    id: 'a-sofi',
    type: 'evento',
    eventName: 'Cumpleaños de Sofi',
    startDate: '2026-12-19',
    endDate: '2026-12-19',
    weekdays: [],
    createdBy: 'Paula Cárdenas',
    cancelled: false,
    passes: [
      pass('p-s1', 'Daniela Ospina', 'VP-149 832', { document: '1020448812' }),
      pass('p-s2', 'Laura Gil', 'VP-873 205'),
      pass('p-s3', 'Martina Gil', 'VP-307 914'),
      pass('p-s4', 'Felipe Duarte', 'VP-652 480'),
      pass('p-s5', 'Valeria Soto', 'VP-918 366', { sent: false }),
      pass('p-s6', 'Juan José Soto', 'VP-034 771', { sent: false }),
    ],
  },
  {
    id: 'a-andrea',
    type: 'servicio',
    eventName: '',
    startDate: '2026-11-02',
    endDate: '2027-05-02',
    weekdays: [1, 3, 6],
    createdBy: 'Paula Cárdenas',
    cancelled: false,
    passes: [
      pass('p-andrea', 'Andrea Gómez', 'VP-650 219', {
        document: '1032456789',
        entryAt: '08:05',
        entryDay: '2026-12-12',
      }),
    ],
  },
  {
    id: 'a-carlos',
    type: 'servicio',
    eventName: '',
    startDate: '2026-12-15',
    endDate: '2026-12-18',
    weekdays: [2, 3, 4, 5],
    createdBy: 'Andrés Cárdenas',
    cancelled: false,
    passes: [pass('p-carlos', 'Carlos Ruiz (técnico Claro)', 'VP-777 310')],
  },
];

/* ---------- dates ---------- */

const asDate = (iso: string) => new Date(`${iso}T12:00:00Z`);
export const weekdayOf = (iso: string) => asDate(iso).getUTCDay();
export const addDays = (iso: string, days: number) =>
  new Date(asDate(iso).getTime() + days * 86_400_000)
    .toISOString()
    .slice(0, 10);

const MONTHS = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sept',
  'oct',
  'nov',
  'dic',
];
export const formatDay = (iso: string, today: string) => {
  if (iso === today) return 'Hoy';
  if (iso === addDays(today, 1)) return 'Mañana';
  if (iso === addDays(today, -1)) return 'Ayer';
  const d = asDate(iso);
  return `${WEEKDAY_NAMES[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};
export const formatLongDay = (iso: string) => {
  const d = asDate(iso);
  return `${WEEKDAY_NAMES[d.getUTCDay()]} ${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()]}`;
};
export const formatTime = (hhmm: string) => {
  const [h = 0, m = 0] = hhmm.split(':').map(Number);
  const suffix = h < 12 ? 'a. m.' : 'p. m.';
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${suffix}`;
};
export const describeWeekdays = (weekdays: ReadonlyArray<number>) =>
  WEEK_ORDER.filter((d) => weekdays.includes(d))
    .map((d) => WEEKDAY_NAMES[d])
    .join(', ');

/* ---------- state and edit rules (#8) ---------- */

export type AuthState = 'vigente' | 'programada' | 'vencida' | 'cancelada';
export const stateOf = (auth: Authorization, today: string): AuthState => {
  if (auth.cancelled) return 'cancelada';
  if (auth.endDate < today) return 'vencida';
  if (auth.startDate > today) return 'programada';
  return 'vigente';
};

export const livePasses = (auth: Authorization) =>
  auth.passes.filter((p) => !p.cancelled);
export const hasEntered = (p: Pass) => p.entryAt !== null;
export const isInside = (p: Pass) => p.entryAt !== null && p.exitAt === null;

export const titleOf = (auth: Authorization) =>
  auth.type === 'evento'
    ? auth.eventName || 'Evento'
    : (auth.passes[0]?.name ?? '');
export const firstName = (name: string) => name.split(' ')[0] ?? name;

export const validityOf = (auth: Authorization, today: string) => {
  if (auth.type !== 'servicio') return formatDay(auth.startDate, today);
  return `${describeWeekdays(auth.weekdays)} · hasta ${formatDay(auth.endDate, today)}`;
};

/** Why the whole Autorización is read-only, or `null` when it can be edited. */
export const closedReason = (auth: Authorization, today: string) => {
  const state = stateOf(auth, today);
  if (state === 'cancelada')
    return 'Esta Autorización está cancelada. No se edita: crea una nueva.';
  if (state === 'vencida')
    return `Esta Autorización venció ${auth.type === 'servicio' ? 'el' : 'el día de la visita,'} ${formatLongDay(auth.endDate)}. Ya no se edita: crea una nueva.`;
  return null;
};

export const TYPE_LOCK =
  'El Tipo y el Apartamento no cambian. Para otro Tipo, cancela esta y crea una nueva.';

/** Why a guest's name and document are locked (#8: only before the first Ingreso). */
export const visitorLockReason = (p: Pass, today: string) =>
  p.entryAt === null
    ? null
    : `${firstName(p.name)} ya ingresó (${p.entryDay === today ? 'hoy' : formatLongDay(p.entryDay ?? today)}, ${formatTime(p.entryAt)}): sus datos ya no se editan.`;

/**
 * Why the start date is locked. PROPOSAL beyond #8: once a Pase was used the
 * day doesn't move (Temporal, Evento) and a started Servicio keeps «Desde».
 */
export const startLockReason = (auth: Authorization, today: string) => {
  if (auth.type === 'servicio')
    return auth.startDate <= today && auth.passes.some(hasEntered)
      ? `El Servicio empezó el ${formatLongDay(auth.startDate)}. Puedes cambiar «Hasta» y los días.`
      : null;
  const entered = auth.passes.filter(hasEntered);
  if (entered.length === 0) return null;
  return auth.type === 'temporal'
    ? 'El Pase ya se usó: la fecha no se mueve. Para otro día, crea una Autorización nueva.'
    : `Ya entraron ${entered.length} invitados: la fecha del Evento no se mueve.`;
};

export const removeLockReason = (auth: Authorization, p: Pass) => {
  if (hasEntered(p))
    return `${firstName(p.name)} ya ingresó: no se quita de la lista.`;
  const isLast = livePasses(auth).length === 1;
  return isLast
    ? 'Es el último invitado. Para quitarlo, cancela el Evento.'
    : null;
};

/** The dates' validation, with the limits of #8. */
export const dateError = (auth: Authorization, draft: Draft, today: string) => {
  const startMoved = draft.startDate !== auth.startDate;
  if (startMoved && draft.startDate < today)
    return 'La fecha no puede ser pasada.';
  if (auth.type !== 'servicio')
    return draft.startDate > addDays(today, 90)
      ? 'Temporal y Evento se autorizan hasta 90 días hacia adelante.'
      : null;
  if (draft.endDate < today) return '«Hasta» no puede ser pasada.';
  if (draft.endDate < draft.startDate)
    return '«Hasta» debe ser posterior a «Desde».';
  if (draft.endDate > addDays(draft.startDate, 365))
    return 'Un Servicio dura máximo 1 año; luego crea otro.';
  if (draft.weekdays.length === 0) return 'Elige al menos un día de la semana.';
  return null;
};

export const draftOf = (auth: Authorization, part: string): Draft => ({
  authId: auth.id,
  part,
  startDate: auth.startDate,
  endDate: auth.endDate,
  weekdays: auth.weekdays,
  eventName: auth.eventName,
  name: auth.passes[0]?.name ?? '',
  document: auth.passes[0]?.document ?? '',
  guests:
    part === 'add'
      ? [{ passId: null, name: '', document: '' }]
      : part === 'all' && auth.type === 'evento'
        ? livePasses(auth).map((p) => ({
            passId: p.id,
            name: p.name,
            document: p.document,
          }))
        : [],
  removed: [],
  error: null,
});

/** What a cancellation does, in the confirmation. */
export const cancelConsequences = (auth: Authorization) => {
  const inside = auth.passes.filter(isInside);
  const unused = livePasses(auth).filter((p) => !hasEntered(p));
  if (auth.type === 'evento')
    return [
      `Se cancelan los ${unused.length} Pases sin usar. En portería saldrá «Autorización cancelada».`,
      inside.length > 0
        ? `${inside.length} invitado${inside.length > 1 ? 's siguen' : ' sigue'} dentro: su Visita no se cierra y el Portero registra la Salida.`
        : 'Quienes ya entraron conservan su Visita en el Historial.',
    ];
  const p = auth.passes[0];
  const name = firstName(p?.name ?? '');
  if (auth.type === 'servicio' && p !== undefined && isInside(p))
    return [
      `${name} está dentro desde las ${formatTime(p.entryAt ?? '')}: su Visita sigue abierta y el Portero registra la Salida.`,
      'Desde ahora el Pase no sirve para volver a entrar.',
    ];
  if (auth.type === 'servicio')
    return [
      `El Pase de ${name} deja de servir para los ingresos que faltan. En portería saldrá «Autorización cancelada».`,
    ];
  return [
    `El Pase de ${name} deja de servir. Si ya se lo enviaste, el enlace mostrará «Autorización cancelada».`,
  ];
};
