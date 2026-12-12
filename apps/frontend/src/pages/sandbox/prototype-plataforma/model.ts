/*
 * PROTOTYPE, throwaway (#47): the in-memory state of `/plataforma`. Every
 * variant draws this one Model and sends these messages; nothing reaches the
 * backend.
 */
import { Option, Predicate, Schema } from 'effect';
import { UiSchema, Validation } from 'effect/ui';

import * as MembershipsShared from '@repo/backend/shared/memberships';
import * as ResidentialUnitsShared from '@repo/backend/shared/residentialUnits';

import type { SessionUser } from '#domain/Session';

export const PrototypeVariant = Schema.Literals(['A', 'B', 'C']);
export type PrototypeVariant = typeof PrototypeVariant.Type;

export const VARIANTS = [
  { key: 'A', name: 'Consola con pestañas' },
  { key: 'B', name: 'Lista y detalle' },
  { key: 'C', name: 'Tablero y alta guiada' },
] as const satisfies ReadonlyArray<{ key: PrototypeVariant; name: string }>;

export const Scenario = Schema.Literals([
  'vacia',
  'preparacion',
  'operando',
  'vencida',
]);
export type Scenario = typeof Scenario.Type;

export const SCENARIOS = [
  { key: 'vacia', label: 'Vacía' },
  { key: 'preparacion', label: 'En preparación' },
  { key: 'operando', label: 'Operando' },
  { key: 'vencida', label: 'Invitación vencida' },
] as const satisfies ReadonlyArray<{ key: Scenario; label: string }>;

export const Screen = Schema.Literals(['plataforma', 'entrada', 'miembro']);
export type Screen = typeof Screen.Type;

export const SCREENS = [
  { key: 'plataforma', label: '/plataforma' },
  { key: 'entrada', label: 'Entrada' },
  { key: 'miembro', label: 'Miembro' },
] as const satisfies ReadonlyArray<{ key: Screen; label: string }>;

/** The fixed "today" of the prototype, so expiry reads the same on every run. */
export const NOW = Date.UTC(2026, 11, 12, 15, 0);
const DAY = 24 * 60 * 60 * 1000;
export const INVITATION_DAYS = 30;

export const FAKE_SUPERADMIN: SessionUser = {
  id: 'user_superadmin',
  email: 'sofia@visitpass.co',
  firstName: 'Sofía',
  lastName: 'Gómez',
  profilePictureUrl: null,
  lastSignInAt: null,
  updatedAt: '2026-12-12T15:00:00.000Z',
};

// ---------------------------------------------------------------------------
// Datos legales

export const LegalFieldName = Schema.Literals([
  'legalName',
  'nit',
  'address',
  'city',
  'contactPerson',
  'contactHours',
  'phone',
  'email',
  'retentionMonths',
  'approvalBody',
  'approvalDate',
  'contractVersion',
  'contractSignedAt',
]);
export type LegalFieldName = typeof LegalFieldName.Type;

export const LegalData = Schema.Struct({
  legalName: Schema.String,
  nit: Schema.String,
  address: Schema.String,
  city: Schema.String,
  contactPerson: Schema.String,
  contactHours: Schema.String,
  phone: Schema.String,
  email: Schema.String,
  retentionMonths: Schema.String,
  approvalBody: Schema.String,
  approvalDate: Schema.String,
  contractVersion: Schema.String,
  contractSignedAt: Schema.String,
});
export type LegalData = typeof LegalData.Type;

export const LEGAL_LABELS: Record<LegalFieldName, string> = {
  legalName: 'Razón social',
  nit: 'NIT',
  address: 'Dirección',
  city: 'Ciudad',
  contactPerson: 'Persona o área que atiende',
  contactHours: 'Horario de atención',
  phone: 'Teléfono',
  email: 'Correo de la administración',
  retentionMonths: 'Plazo de retención',
  approvalBody: 'Órgano que aprobó la política',
  approvalDate: 'Fecha de aprobación',
  contractVersion: 'Contrato de transmisión',
  contractSignedAt: 'Fecha de firma del contrato',
};

/** The legal data in the four groups every variant shows. */
export const LEGAL_GROUPS = [
  {
    key: 'responsable',
    title: 'Responsable',
    description: 'Quién trata los datos de Visitantes y Membresías.',
    fields: ['legalName', 'nit', 'address', 'city'],
  },
  {
    key: 'atencion',
    title: 'Atención de solicitudes',
    description: 'A quién acuden los titulares para consultar o reclamar.',
    fields: ['contactPerson', 'contactHours', 'phone', 'email'],
  },
  {
    key: 'retencion',
    title: 'Retención',
    description:
      'Meses que se conservan los datos de una Visita o de una Membresía revocada.',
    fields: ['retentionMonths'],
  },
  {
    key: 'aprobacion',
    title: 'Aprobación y contrato',
    description:
      'Quién aprobó la Política de tratamiento y el Contrato de transmisión firmado.',
    fields: [
      'approvalBody',
      'approvalDate',
      'contractVersion',
      'contractSignedAt',
    ],
  },
] as const satisfies ReadonlyArray<{
  key: string;
  title: string;
  description: string;
  fields: ReadonlyArray<LegalFieldName>;
}>;
export type LegalGroupKey = (typeof LEGAL_GROUPS)[number]['key'];

export const APPROVAL_BODY_OPTIONS = [
  { value: 'asamblea', label: 'Asamblea de copropietarios' },
  { value: 'consejo', label: 'Consejo de administración' },
  { value: 'administrador', label: 'Administrador' },
];

/** The Contratos de transmisión the code knows, next to `docs/legal/`. */
export const CONTRACT_OPTIONS = [
  { value: 'v1', label: 'Contrato de transmisión v1 · oct. 2026' },
  { value: 'v2', label: 'Contrato de transmisión v2 · dic. 2026' },
];

const NIT_WEIGHTS = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
const NIT_SHAPE = /^\d{6,10}-\d$/;
const compactNit = (value: string) => value.replace(/[.\s]/g, '');

/** DIAN check digit of a NIT body. */
const nitCheckDigit = (body: string) => {
  const sum = body
    .split('')
    .reverse()
    .reduce((total, digit, i) => total + Number(digit) * NIT_WEIGHTS[i]!, 0);
  const rest = sum % 11;
  return rest > 1 ? 11 - rest : rest;
};

const isNitShape = (value: string) => NIT_SHAPE.test(compactNit(value));
const hasValidCheckDigit = (value: string) => {
  const [body = '', digit = ''] = compactNit(value).split('-');
  return nitCheckDigit(body) === Number(digit);
};

/** A Colombian mobile (3XX) or a landline with its 60X indicative. */
const isColombianPhone = (value: string) => {
  const digits = value.replace(/[\s()-]/g, '').replace(/^\+?57(?=\d{10}$)/, '');
  return /^3\d{9}$/.test(digits) || /^60[1-8]\d{7}$/.test(digits);
};

const isRetentionMonths = (value: string) => {
  const isInteger = /^\d+$/.test(value.trim());
  const months = Number(value);
  return isInteger && months >= 3 && months <= 24;
};

/** Required only once the unit operates; formats are checked whenever filled. */
const requiredWhenOperating =
  (message: string) => (values: { readonly mode: string }) =>
    values.mode === 'operating' ? message : false;

export const LegalForm = Validation.make(
  {
    mode: {},
    legalName: { required: requiredWhenOperating('Escribe la razón social.') },
    nit: {
      required: requiredWhenOperating('Escribe el NIT.'),
      rules: [
        [
          isNitShape,
          'Escribe el NIT con su dígito de verificación, como 900.482.913-1.',
        ],
        [
          hasValidCheckDigit,
          'El dígito de verificación no corresponde a este NIT.',
        ],
      ],
    },
    address: { required: requiredWhenOperating('Escribe la dirección.') },
    city: { required: requiredWhenOperating('Escribe la ciudad.') },
    contactPerson: {
      required: requiredWhenOperating('Escribe quién atiende las solicitudes.'),
    },
    contactHours: {
      required: requiredWhenOperating('Escribe el horario de atención.'),
    },
    phone: {
      required: requiredWhenOperating('Escribe el teléfono.'),
      rules: [
        [
          isColombianPhone,
          'Escribe un celular (300 123 4567) o un fijo con indicativo (604 123 4567).',
        ],
      ],
    },
    email: {
      required: requiredWhenOperating('Escribe el correo.'),
      rules: [Validation.Rule.email('Escribe un correo válido.')],
    },
    retentionMonths: {
      required: requiredWhenOperating('Escribe el Plazo de retención.'),
      rules: [[isRetentionMonths, 'Escribe un número entero de 3 a 24.']],
    },
    approvalBody: {
      required: requiredWhenOperating(
        'Elige el órgano que aprobó la política.'
      ),
    },
    approvalDate: {
      required: requiredWhenOperating('Escribe la fecha de aprobación.'),
    },
    contractVersion: {
      required: requiredWhenOperating('Elige el Contrato de transmisión.'),
    },
    contractSignedAt: {
      required: requiredWhenOperating('Escribe la fecha de firma.'),
    },
  },
  { mode: 'onSubmit' }
);

/** The form seeded from a unit's saved data. */
export const legalFormOf = (unit: Unit) =>
  LegalForm.init({ ...unit.legal, mode: unit.status });

/** Legal fields that are empty or invalid: what keeps a unit from operating. */
export const missingLegalFields = (
  legal: LegalData
): ReadonlyArray<LegalFieldName> => {
  const form = LegalForm.submit(
    LegalForm.init({ ...legal, mode: 'operating' })
  );
  const { fields } = LegalForm.validate(form);
  return LegalFieldName.literals.filter(
    (name) => fields[name]._tag === 'Invalid'
  );
};

export const EMPTY_LEGAL: LegalData = {
  legalName: '',
  nit: '',
  address: '',
  city: '',
  contactPerson: '',
  contactHours: '',
  phone: '',
  email: '',
  retentionMonths: '12',
  approvalBody: '',
  approvalDate: '',
  contractVersion: '',
  contractSignedAt: '',
};

// ---------------------------------------------------------------------------
// Unidades residenciales

export const UnitStatus = Schema.Literals(['preparing', 'operating']);
export type UnitStatus = typeof UnitStatus.Type;

export const AdminStatus = Schema.Literals(['active', 'pending', 'revoked']);

export const Administrator = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  email: Schema.String,
  status: AdminStatus,
  /** When the last Invitación went out; it expires 30 days later. */
  invitedAt: Schema.Finite,
  changedAt: Schema.Finite,
});
export type Administrator = typeof Administrator.Type;

export const NoticeVersion = Schema.Struct({
  version: Schema.Finite,
  publishedAt: Schema.Finite,
  changes: Schema.Array(Schema.String),
});
export type NoticeVersion = typeof NoticeVersion.Type;

export const ContractRecord = Schema.Struct({
  version: Schema.String,
  signedAt: Schema.String,
  replacedAt: Schema.Finite,
});

export const Unit = Schema.Struct({
  slug: Schema.String,
  name: Schema.String,
  groupingWord: ResidentialUnitsShared.GroupingWord,
  status: UnitStatus,
  createdAt: Schema.Finite,
  operatingSince: Schema.NullOr(Schema.Finite),
  legal: LegalData,
  notices: Schema.Array(NoticeVersion),
  contractHistory: Schema.Array(ContractRecord),
  administrators: Schema.Array(Administrator),
  apartments: Schema.Finite,
  members: Schema.Finite,
});
export type Unit = typeof Unit.Type;

export const isInvitationExpired = (admin: Administrator) =>
  admin.status === 'pending' && NOW - admin.invitedAt > INVITATION_DAYS * DAY;

export const daysLeft = (admin: Administrator) =>
  Math.max(0, Math.ceil((admin.invitedAt + INVITATION_DAYS * DAY - NOW) / DAY));

/** "Activo", "Pendiente · vence en 25 días", "Invitación vencida" or "Revocado". */
export const formatAdminStatus = (admin: Administrator) => {
  if (admin.status === 'active') return 'Activo';
  if (admin.status === 'revoked') return 'Revocado';
  if (isInvitationExpired(admin)) return 'Invitación vencida';
  return `Pendiente · vence en ${daysLeft(admin)} días`;
};

export const adminStatusVariant = (admin: Administrator) => {
  if (admin.status === 'active') return 'success' as const;
  if (admin.status === 'revoked') return 'outline' as const;
  if (isInvitationExpired(admin)) return 'destructive' as const;
  return 'warning' as const;
};

/** The unit's Administrador summary for lists: the worst state wins. */
export const adminSummary = (unit: Unit) => {
  const current = unit.administrators.filter(
    ({ status }) => status !== 'revoked'
  );
  const active = current.filter(({ status }) => status === 'active');
  const expired = current.filter(isInvitationExpired);
  const pending = current.filter(
    (admin) => admin.status === 'pending' && !isInvitationExpired(admin)
  );
  if (active.length > 0)
    return {
      label: active.length === 1 ? active[0]!.name : `${active.length} activos`,
      detail: active.length === 1 ? 'Activo' : undefined,
      variant: 'success' as const,
    };
  if (expired.length > 0)
    return {
      label: expired[0]!.email,
      detail: 'Invitación vencida',
      variant: 'destructive' as const,
    };
  if (pending.length > 0)
    return {
      label: pending[0]!.email,
      detail: 'Pendiente',
      variant: 'warning' as const,
    };
  return {
    label: 'Sin Administrador',
    detail: undefined,
    variant: 'destructive' as const,
  };
};

const DATE_FORMAT = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'America/Bogota',
});
export const formatDate = (ms: number) => DATE_FORMAT.format(ms);
export const formatIsoDate = (iso: string) =>
  iso === '' ? '' : DATE_FORMAT.format(Date.parse(`${iso}T12:00:00Z`));

export const formatGroupingWord = (word: Unit['groupingWord']) =>
  Predicate.isNull(word)
    ? 'Sin Agrupación'
    : `${word.charAt(0).toUpperCase()}${word.slice(1)}`;

export const GROUPING_OPTIONS = [
  ...ResidentialUnitsShared.GROUPING_WORDS.map((word) => ({
    value: word,
    label: formatGroupingWord(word),
  })),
  { value: 'ninguna', label: 'Ninguna (una sola Agrupación)' },
];

/** "Conjunto Los Álamos" → "conjunto-los-alamos". */
export const slugify = (name: string) =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, ResidentialUnitsShared.SLUG_MAX_LENGTH);

// ---------------------------------------------------------------------------
// Forms

const { email: adminEmailSchema } =
  MembershipsShared.InviteMembershipDto.fields;
const ADMIN_EMAIL_ERROR = 'Escribe un correo válido.';

export const CreateUnitForm = Validation.make(
  {
    name: {
      required: 'Escribe el nombre visible.',
      rules: [
        Validation.Rule.maxLength(
          ResidentialUnitsShared.NAME_MAX_LENGTH,
          `Usa máximo ${ResidentialUnitsShared.NAME_MAX_LENGTH} caracteres.`
        ),
      ],
    },
    slug: {
      required: 'Escribe el slug.',
      rules: [
        Validation.Rule.pattern(
          /^[a-z0-9]+(-[a-z0-9]+)*$/,
          'Solo minúsculas, números y guiones entre palabras.'
        ),
      ],
    },
    groupingWord: { required: 'Elige la palabra de Agrupación.' },
    adminName: { required: 'Escribe el nombre del Administrador.' },
    adminEmail: {
      required: ADMIN_EMAIL_ERROR,
      rules: [Validation.Rule.fromSchema(adminEmailSchema, ADMIN_EMAIL_ERROR)],
    },
  },
  { mode: 'onSubmit' }
);
export const EMPTY_CREATE_FORM = CreateUnitForm.init({
  name: '',
  slug: '',
  groupingWord: '',
  adminName: '',
  adminEmail: '',
});

export const InviteAdminForm = Validation.make(
  {
    name: { required: 'Escribe el nombre.' },
    email: {
      required: ADMIN_EMAIL_ERROR,
      rules: [Validation.Rule.fromSchema(adminEmailSchema, ADMIN_EMAIL_ERROR)],
    },
  },
  { mode: 'onSubmit' }
);
export const EMPTY_INVITE_FORM = InviteAdminForm.init({ name: '', email: '' });

// ---------------------------------------------------------------------------
// The Model and its messages

export const DetailSection = Schema.Literals(['legal', 'versions', 'admins']);
export type DetailSection = typeof DetailSection.Type;

export const Dialog = Schema.Literals([
  'none',
  'create',
  'invite',
  'enable',
  'confirmSave',
  'remove',
]);

export const ListFilter = Schema.Literals(['all', 'preparing', 'operating']);
export type ListFilter = typeof ListFilter.Type;

export const StageModel = Schema.Struct({
  units: Schema.Array(Unit),
  /** The open unit's slug; null shows the list. */
  selected: Schema.NullOr(Schema.String),
  /** B and C draw the creation form in the page instead of a dialog. */
  creating: Schema.Boolean,
  createForm: CreateUnitForm.State,
  slugEdited: Schema.Boolean,
  slugTaken: Schema.Boolean,
  legalForm: LegalForm.State,
  section: DetailSection,
  dialog: Dialog,
  inviteForm: InviteAdminForm.State,
  removeTarget: Schema.NullOr(Schema.String),
  filter: ListFilter,
  query: Schema.String,
  /** C: the open step of the guided detail. */
  openStep: Schema.String,
});
export type StageModel = typeof StageModel.Type;

export const CreateFieldName = Schema.Literals([
  'name',
  'slug',
  'adminName',
  'adminEmail',
]);

export const StageMessage = UiSchema.TaggedEnum({
  ClickedUnit: { slug: Schema.String },
  ClickedBackToList: {},
  ClickedNewUnit: {},
  ClosedCreate: {},
  ChangedCreateField: { name: CreateFieldName, value: Schema.String },
  PickedGroupingWord: { value: Schema.String },
  SubmittedCreate: {},
  ChangedLegalField: { name: LegalFieldName, value: Schema.String },
  SubmittedLegal: {},
  ClickedDiscardLegal: {},
  ConfirmedSaveLegal: {},
  SelectedSection: { value: Schema.String },
  ClickedMissingField: { name: LegalFieldName },
  ClickedEnable: {},
  ConfirmedEnable: {},
  ClosedDialog: {},
  ClickedInviteAdmin: {},
  ChangedInviteField: {
    name: Schema.Literals(['name', 'email']),
    value: Schema.String,
  },
  SubmittedInvite: {},
  ClickedResendAdmin: { id: Schema.String },
  ClickedRemoveAdmin: { id: Schema.String },
  ConfirmedRemoveAdmin: {},
  ChangedFilter: { value: Schema.String },
  ChangedQuery: { value: Schema.String },
  ToggledStep: { step: Schema.String },
  PickedMenuItem: { value: Schema.String },
});
export type StageMessage = typeof StageMessage.Type;

export const selectedUnit = (model: StageModel) =>
  Predicate.isNull(model.selected)
    ? undefined
    : model.units.find(({ slug }) => slug === model.selected);

/** Whether the legal form differs from the saved data. */
export const isLegalDirty = (model: StageModel, unit: Unit) =>
  LegalFieldName.literals.some(
    (name) => model.legalForm.values[name] !== unit.legal[name]
  );

export const changedLegalLabels = (model: StageModel, unit: Unit) =>
  LegalFieldName.literals
    .filter((name) => model.legalForm.values[name] !== unit.legal[name])
    .map((name) => LEGAL_LABELS[name]);

export const validLegalValues = (form: typeof LegalForm.State.Type) =>
  Option.map(LegalForm.validate(form).value, (values) => {
    const { mode: _mode, ...legal } = values;
    return legal;
  });

// ---------------------------------------------------------------------------
// Seed data

const daysAgo = (days: number) => NOW - days * DAY;

const COMPLETE_PARQUE: LegalData = {
  legalName: 'Edificio Torres del Parque P.H.',
  nit: '900.482.913-1',
  address: 'Calle 10 # 43A-30',
  city: 'Medellín',
  contactPerson: 'Administración',
  contactHours: 'Lunes a viernes, 8:00 a 17:00',
  phone: '604 444 1234',
  email: 'administracion@torresdelparque.co',
  retentionMonths: '12',
  approvalBody: 'consejo',
  approvalDate: '2026-11-04',
  contractVersion: 'v2',
  contractSignedAt: '2026-11-10',
};

const COMPLETE_SAN_DIEGO: LegalData = {
  legalName: 'Urbanización Reserva de San Diego P.H.',
  nit: '901.233.775-8',
  address: 'Carrera 25 # 1A Sur-155',
  city: 'Envigado',
  contactPerson: 'Consejo de administración',
  contactHours: 'Martes y jueves, 9:00 a 12:00',
  phone: '310 555 0199',
  email: 'consejo@reservasandiego.co',
  retentionMonths: '18',
  approvalBody: 'asamblea',
  approvalDate: '2026-12-01',
  contractVersion: 'v2',
  contractSignedAt: '2026-12-05',
};

const PARTIAL_ALMENDROS: LegalData = {
  ...EMPTY_LEGAL,
  legalName: 'Conjunto Residencial Los Almendros P.H.',
  address: 'Carrera 45 # 12-30',
  city: 'Bello',
  contactPerson: 'Administración',
  phone: '300 123 4567',
  email: 'admin@losalmendros.co',
};

const torresDelParque: Unit = {
  slug: 'torres-del-parque',
  name: 'Torres del Parque',
  groupingWord: 'torre',
  status: 'operating',
  createdAt: daysAgo(70),
  operatingSince: daysAgo(55),
  legal: COMPLETE_PARQUE,
  notices: [
    {
      version: 2,
      publishedAt: daysAgo(12),
      changes: ['Contrato de transmisión', 'Fecha de firma del contrato'],
    },
    { version: 1, publishedAt: daysAgo(55), changes: ['Primera versión'] },
  ],
  contractHistory: [
    { version: 'v1', signedAt: '2026-10-08', replacedAt: daysAgo(12) },
  ],
  administrators: [
    {
      id: 'a1',
      name: 'Marta Ochoa',
      email: 'marta.ochoa@correo.co',
      status: 'active',
      invitedAt: daysAgo(70),
      changedAt: daysAgo(68),
    },
    {
      id: 'a2',
      name: 'Julián Pérez',
      email: 'julian.perez@correo.co',
      status: 'pending',
      invitedAt: daysAgo(3),
      changedAt: daysAgo(3),
    },
    {
      id: 'a3',
      name: 'Carlos Ríos',
      email: 'carlos.rios@correo.co',
      status: 'revoked',
      invitedAt: daysAgo(70),
      changedAt: daysAgo(20),
    },
  ],
  apartments: 120,
  members: 214,
};

const losAlmendros = (invitedDaysAgo: number): Unit => ({
  slug: 'los-almendros',
  name: 'Conjunto Los Almendros',
  groupingWord: 'torre',
  status: 'preparing',
  createdAt: daysAgo(invitedDaysAgo),
  operatingSince: null,
  legal: PARTIAL_ALMENDROS,
  notices: [],
  contractHistory: [],
  administrators: [
    {
      id: 'b1',
      name: 'Laura Restrepo',
      email: 'laura.restrepo@correo.co',
      status: 'pending',
      invitedAt: daysAgo(invitedDaysAgo),
      changedAt: daysAgo(invitedDaysAgo),
    },
  ],
  apartments: 0,
  members: 0,
});

const sanDiego: Unit = {
  slug: 'reserva-de-san-diego',
  name: 'Reserva de San Diego',
  groupingWord: 'manzana',
  status: 'preparing',
  createdAt: daysAgo(14),
  operatingSince: null,
  legal: COMPLETE_SAN_DIEGO,
  notices: [],
  contractHistory: [],
  administrators: [
    {
      id: 'c1',
      name: 'Andrés Cardona',
      email: 'andres.cardona@correo.co',
      status: 'active',
      invitedAt: daysAgo(14),
      changedAt: daysAgo(13),
    },
  ],
  apartments: 48,
  members: 9,
};

const altosDeLaColina: Unit = {
  slug: 'altos-de-la-colina',
  name: 'Altos de la Colina',
  groupingWord: null,
  status: 'preparing',
  createdAt: daysAgo(41),
  operatingSince: null,
  legal: { ...EMPTY_LEGAL, legalName: 'Edificio Altos de la Colina P.H.' },
  notices: [],
  contractHistory: [],
  administrators: [
    {
      id: 'd1',
      name: 'Pilar Montoya',
      email: 'pilar.montoya@correo.co',
      status: 'pending',
      invitedAt: daysAgo(41),
      changedAt: daysAgo(41),
    },
  ],
  apartments: 0,
  members: 0,
};

/** Each scenario's units, and the unit it opens unless the URL names another. */
export const SCENARIO_SEEDS: Record<
  Scenario,
  { readonly units: ReadonlyArray<Unit>; readonly focus: string | null }
> = {
  vacia: { units: [], focus: null },
  preparacion: {
    units: [losAlmendros(5), sanDiego, torresDelParque],
    focus: 'los-almendros',
  },
  operando: {
    units: [losAlmendros(5), sanDiego, torresDelParque],
    focus: 'torres-del-parque',
  },
  vencida: {
    units: [altosDeLaColina, losAlmendros(5), sanDiego, torresDelParque],
    focus: 'altos-de-la-colina',
  },
};
