/**
 * Deterministic demo data for every fixture world, typed by the backend's own
 * public Confect projections. Values are decoded (what Confect hands the UI),
 * timestamps are fixed relative to `NOW`, and nobody has a profile picture.
 *
 * A world is the state of the two boundaries. Scenes in `scenarios.mjs` pick a
 * world and then drive the real UI to the state they capture.
 */
import type * as Ref from '@confect/core/Ref';
import * as Predicate from 'effect/Predicate';

import type refs from '@repo/backend/refs';
import * as MembershipsShared from '@repo/backend/shared/memberships';

import { NoUserIdentityFoundError } from '../../../packages/backend/src/confect/modules/authentication/domain/errors';
import type {
  CallName,
  CallOutcome,
  FixtureSession,
  FixtureUser,
  FixtureWorld,
} from './protocol';

/** Matches the fixed browser clock in `capture.mjs`. */
export const NOW = Date.UTC(2026, 0, 15, 17, 0, 0);
const DAY_MS = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => NOW - days * DAY_MS;
const daysFromNow = (days: number) => NOW + days * DAY_MS;

type MyAccess = NonNullable<
  Ref.Returns<typeof refs.public.memberships.myAccess>
>;
type AccessibleUnit = MyAccess['units'][number];
type ResidentialUnit = AccessibleUnit['residentialUnit'];
type OwnMembership = AccessibleUnit['memberships'][number];
type PendingInvitation = MyAccess['pendingInvitations'][number];
type MembershipSummary = Ref.Returns<
  typeof refs.public.memberships.list
>[number];
type Apartment = Ref.Returns<typeof refs.public.apartments.list>[number];
type StoredUser = NonNullable<Ref.Returns<typeof refs.public.users.me>>;

type UnitId = ResidentialUnit['_id'];
type MembershipId = MembershipSummary['_id'];
type ApartmentId = Apartment['_id'];
type UserId = StoredUser['_id'];

// Ids are opaque strings to the UI; these mint the branded types for fixtures.
const unitId = (value: string) => value as UnitId;
const membershipId = (value: string) => value as MembershipId;
const apartmentId = (value: string) => value as ApartmentId;
const userId = (value: string) => value as UserId;

// -*******************************************************************************-
// Residential units
// -*******************************************************************************-

const almendros: ResidentialUnit = {
  _id: unitId('unit_almendros'),
  _creationTime: daysAgo(120),
  name: 'Conjunto Los Almendros',
  slug: 'los-almendros',
  groupingWord: 'torre',
  externalOrganizationId: 'org_almendros',
};

const mirador: ResidentialUnit = {
  _id: unitId('unit_mirador'),
  _creationTime: daysAgo(90),
  name: 'Edificio El Mirador',
  slug: 'el-mirador',
  groupingWord: null,
  externalOrganizationId: 'org_mirador',
};

const bosque: ResidentialUnit = {
  _id: unitId('unit_bosque'),
  _creationTime: daysAgo(60),
  name: 'Conjunto Bosque Real',
  slug: 'bosque-real',
  groupingWord: 'bloque',
  externalOrganizationId: 'org_bosque',
};

// -*******************************************************************************-
// People
// -*******************************************************************************-

const person = (
  id: string,
  firstName: string,
  lastName: string,
  email: string
): FixtureUser => ({
  id,
  email,
  emailVerified: true,
  firstName,
  lastName,
  profilePictureUrl: null,
});

const ana = person('user_ana', 'Ana María', 'Rojas', 'ana.rojas@example.org');
const lucia = person('user_lucia', 'Lucía', 'Gómez', 'lucia.gomez@example.org');
const jorge = person(
  'user_jorge',
  'Jorge',
  'Ramírez',
  'jorge.ramirez@example.org'
);
const valentina = person(
  'user_valentina',
  'Valentina',
  'Torres',
  'valentina.torres@example.org'
);
const sofia = person(
  'user_sofia',
  'Sofía',
  'Herrera',
  'sofia.herrera@example.org'
);
const pedro = person(
  'user_pedro',
  'Pedro',
  'Navarro',
  'pedro.navarro@example.org'
);

const signedIn = (
  user: FixtureUser,
  organizationId: string | null
): FixtureSession => ({ _tag: 'SignedIn', user, organizationId });

const storedUser = (user: FixtureUser): StoredUser => ({
  _id: userId(`users_${user.id}`),
  _creationTime: daysAgo(30),
  externalId: user.id,
  identityTokenIdentifier: `https://api.workos.com/user_management/client_fixture|${user.id}`,
  email: user.email,
  emailVerified: user.emailVerified,
  firstName: user.firstName,
  lastName: user.lastName,
  profilePictureUrl: user.profilePictureUrl,
  lastSignInAt: Date.UTC(2026, 0, 14, 13, 30, 0),
  locale: 'es-CO',
  externalCreatedAt: daysAgo(30),
  externalUpdatedAt: daysAgo(1),
});

// -*******************************************************************************-
// Access
// -*******************************************************************************-

const own = (
  id: string,
  role: OwnMembership['role'],
  apartment: OwnMembership['apartment'] = null
): OwnMembership => ({ _id: membershipId(id), role, apartment });

const anaAccess: MyAccess = {
  email: ana.email,
  units: [
    {
      residentialUnit: almendros,
      memberships: [own('m_ana_admin', 'administrator')],
    },
    {
      residentialUnit: mirador,
      memberships: [
        own('m_ana_mirador', 'resident', { grouping: null, number: '802' }),
      ],
    },
    {
      residentialUnit: bosque,
      memberships: [
        own('m_ana_bosque_resident', 'resident', {
          grouping: '4',
          number: '12',
        }),
        own('m_ana_bosque_gatekeeper', 'gatekeeper'),
      ],
    },
  ],
  pendingInvitations: [],
};

const invitation = (
  id: string,
  role: PendingInvitation['role'],
  unit: ResidentialUnit,
  apartment: PendingInvitation['apartment'],
  invitationExpiresAt: number
): PendingInvitation => ({
  _id: membershipId(id),
  role,
  apartment,
  residentialUnit: { name: unit.name, groupingWord: unit.groupingWord },
  invitationExpiresAt,
});

// -*******************************************************************************-
// The Administrador's lists for Conjunto Los Almendros
// -*******************************************************************************-

const summary = (
  id: string,
  fields: Omit<MembershipSummary, '_id' | 'invitationExpiresAt'> & {
    readonly invitationExpiresAt?: number;
  }
): MembershipSummary => ({
  _id: membershipId(id),
  ...fields,
  invitationExpiresAt:
    fields.invitationExpiresAt ??
    fields.invitedAt + MembershipsShared.INVITATION_VALIDITY_DAYS * DAY_MS,
});

const almendrosMemberships: ReadonlyArray<MembershipSummary> = [
  summary('m_ana_admin', {
    role: 'administrator',
    name: 'Ana María Rojas',
    email: ana.email,
    status: 'active',
    invitedAt: daysAgo(110),
    invitationDelivery: 'sent',
    acceptedAt: daysAgo(109),
    apartment: null,
  }),
  summary('m_carlos', {
    role: 'resident',
    occupancyType: 'owner',
    name: 'Carlos Pérez',
    email: 'carlos.perez@example.org',
    status: 'active',
    invitedAt: daysAgo(40),
    invitationDelivery: 'sent',
    acceptedAt: daysAgo(39),
    apartment: { grouping: '1', number: '101' },
  }),
  summary('m_lucia', {
    role: 'resident',
    occupancyType: 'tenant',
    name: 'Lucía Gómez',
    email: lucia.email,
    status: 'active',
    invitedAt: daysAgo(35),
    invitationDelivery: 'sent',
    acceptedAt: daysAgo(34),
    apartment: { grouping: '1', number: '101' },
  }),
  summary('m_jorge', {
    role: 'gatekeeper',
    name: 'Jorge Ramírez',
    email: jorge.email,
    status: 'active',
    invitedAt: daysAgo(30),
    invitationDelivery: 'sent',
    acceptedAt: daysAgo(29),
    apartment: null,
  }),
  summary('m_valentina', {
    role: 'resident',
    occupancyType: 'owner',
    name: 'Valentina Torres',
    email: valentina.email,
    status: 'pending',
    invitedAt: daysAgo(4),
    invitationDelivery: 'sent',
    apartment: { grouping: '2', number: '201' },
  }),
  summary('m_andres', {
    role: 'gatekeeper',
    name: 'Andrés Castro',
    email: 'andres.castro@example.org',
    status: 'pending',
    invitedAt: daysAgo(2),
    invitationDelivery: 'skipped',
    apartment: null,
  }),
  summary('m_sofia', {
    role: 'resident',
    occupancyType: 'tenant',
    name: 'Sofía Herrera',
    email: sofia.email,
    status: 'pending',
    invitedAt: daysAgo(33),
    invitationDelivery: 'failed',
    apartment: { grouping: '1', number: '102' },
  }),
  summary('m_camila', {
    role: 'administrator',
    name: 'Camila Vargas',
    email: 'camila.vargas@example.org',
    status: 'rejected',
    invitedAt: daysAgo(20),
    invitationDelivery: 'sent',
    apartment: null,
  }),
  summary('m_daniel', {
    role: 'resident',
    occupancyType: 'owner',
    name: 'Daniel Moreno',
    email: 'daniel.moreno@example.org',
    status: 'withdrawn',
    invitedAt: daysAgo(15),
    invitationDelivery: 'sent',
    apartment: { grouping: '1', number: '201' },
  }),
  summary('m_mateo', {
    role: 'resident',
    occupancyType: 'owner',
    name: 'Mateo Díaz',
    email: 'mateo.diaz@example.org',
    status: 'revoked',
    invitedAt: daysAgo(80),
    invitationDelivery: 'sent',
    acceptedAt: daysAgo(79),
    revokedAt: daysAgo(10),
    apartment: { grouping: '2', number: '202' },
  }),
];

const apartment = (
  id: string,
  grouping: string,
  number: string,
  deactivatedAt?: number
): Apartment => ({
  _id: apartmentId(id),
  _creationTime: daysAgo(100),
  residentialUnitId: almendros._id,
  grouping,
  number,
  ...(Predicate.isUndefined(deactivatedAt) ? {} : { deactivatedAt }),
});

const almendrosApartments: ReadonlyArray<Apartment> = [
  apartment('a_t1_101', '1', '101'),
  apartment('a_t1_102', '1', '102'),
  apartment('a_t1_201', '1', '201'),
  apartment('a_t1_202', '1', '202'),
  apartment('a_t2_101', '2', '101'),
  apartment('a_t2_201', '2', '201'),
  apartment('a_t2_202', '2', '202'),
  apartment('a_t2_301', '2', '301', daysAgo(12)),
];

// -*******************************************************************************-
// Boundary answers
// -*******************************************************************************-

const succeed = <Name extends CallName>(
  value: Extract<CallOutcome<Name>, { _tag: 'Success' }>['value']
): CallOutcome<Name> => ({ _tag: 'Success', value });

/** What a call answers when the world does not say otherwise. */
export const defaultOutcomes: {
  readonly [Name in CallName]?: CallOutcome<Name>;
} = {
  'memberships:accept': succeed<'memberships:accept'>(null),
  'memberships:reject': succeed<'memberships:reject'>(null),
  'memberships:invite': succeed<'memberships:invite'>(
    membershipId('m_new_invitation')
  ),
  'memberships:resendInvitation': succeed<'memberships:resendInvitation'>(null),
  'memberships:withdrawInvitation':
    succeed<'memberships:withdrawInvitation'>(null),
  'memberships:revoke': succeed<'memberships:revoke'>(null),
  'memberships:updateOccupancyType':
    succeed<'memberships:updateOccupancyType'>(null),
  'apartments:create': succeed<'apartments:create'>(
    apartmentId('a_new_apartment')
  ),
  'apartments:rename': succeed<'apartments:rename'>(null),
  'apartments:remove': succeed<'apartments:remove'>('deleted'),
  'residentialUnits:updateGroupingWord':
    succeed<'residentialUnits:updateGroupingWord'>(null),
};

const adminFailures: FixtureWorld['failures'] = {
  'memberships:invite': new MembershipsShared.DuplicateMembershipError(),
  'memberships:revoke': new MembershipsShared.CannotRevokeOwnMembershipError(),
  'memberships:ensureUnitAccess':
    new MembershipsShared.MembershipRequiredError(),
};

const anaQueries = (organizationId: string | null): FixtureWorld['queries'] => {
  const isInAlmendros = organizationId === almendros.externalOrganizationId;

  return {
    'memberships:myAccess': { _tag: 'Success', value: anaAccess },
    'users:me': { _tag: 'Success', value: storedUser(ana) },
    ...(isInAlmendros
      ? {
          'memberships:list': {
            _tag: 'Success',
            value: almendrosMemberships,
          },
          'apartments:list': { _tag: 'Success', value: almendrosApartments },
        }
      : {}),
  };
};

const accessOf = (
  user: FixtureUser,
  units: MyAccess['units'],
  pendingInvitations: MyAccess['pendingInvitations'] = []
): FixtureWorld['queries'] => ({
  'memberships:myAccess': {
    _tag: 'Success',
    value: { email: user.email, units, pendingInvitations },
  },
  'users:me': { _tag: 'Success', value: storedUser(user) },
});

// -*******************************************************************************-
// Worlds
// -*******************************************************************************-

export const worlds = {
  signedOut: { session: { _tag: 'SignedOut' }, queries: {} },
  authLoading: { session: { _tag: 'Loading' }, queries: {} },
  /** Any signed-in session: AuthKit still has a user after sign-out returned. */
  signOutFailed: { session: signedIn(ana, null), queries: anaQueries(null) },
  /** `myAccess` throws an untyped server error, which only a route boundary catches. */
  accessDefect: {
    session: signedIn(ana, null),
    queries: {
      'memberships:myAccess': {
        _tag: 'Defect',
        message: '[CONVEX Q(memberships:myAccess)] Server Error',
      },
    },
  },
  accessLoading: {
    session: signedIn(ana, null),
    queries: { 'memberships:myAccess': { _tag: 'Loading' } },
  },
  accessFailure: {
    session: signedIn(ana, null),
    queries: {
      'memberships:myAccess': {
        _tag: 'Failure',
        error: new NoUserIdentityFoundError(),
      },
    },
  },
  accessSyncing: {
    session: signedIn(pedro, null),
    queries: { 'memberships:myAccess': { _tag: 'Success', value: null } },
  },
  noUnits: { session: signedIn(pedro, null), queries: accessOf(pedro, []) },
  pendingInvitations: {
    session: signedIn(valentina, null),
    queries: accessOf(
      valentina,
      [],
      [
        invitation(
          'm_valentina',
          'resident',
          almendros,
          { grouping: '2', number: '201' },
          daysFromNow(26)
        ),
        invitation(
          'm_valentina_mirador',
          'gatekeeper',
          mirador,
          null,
          daysFromNow(12)
        ),
      ]
    ),
    failures: {
      'memberships:accept': new MembershipsShared.InvitationExpiredError(),
    },
  },
  expiredInvitation: {
    session: signedIn(sofia, null),
    queries: accessOf(
      sofia,
      [],
      [
        invitation(
          'm_sofia',
          'resident',
          almendros,
          { grouping: '1', number: '102' },
          daysAgo(3)
        ),
      ]
    ),
  },
  /** Ana holds three units and her session is not scoped to any of them yet. */
  chooseUnit: {
    session: signedIn(ana, null),
    queries: anaQueries(null),
    failures: adminFailures,
  },
  /** Lucía is a Residente in two units, currently in Los Almendros. */
  resident: {
    session: signedIn(lucia, almendros.externalOrganizationId),
    queries: accessOf(lucia, [
      {
        residentialUnit: almendros,
        memberships: [
          own('m_lucia', 'resident', { grouping: '1', number: '101' }),
        ],
      },
      {
        residentialUnit: mirador,
        memberships: [
          own('m_lucia_mirador', 'resident', { grouping: null, number: '304' }),
        ],
      },
    ]),
  },
  /** Jorge is the only Portero of Los Almendros and has no other unit. */
  gatekeeper: {
    session: signedIn(jorge, almendros.externalOrganizationId),
    queries: accessOf(jorge, [
      {
        residentialUnit: almendros,
        memberships: [own('m_jorge', 'gatekeeper')],
      },
    ]),
  },
  /** Ana administers Los Almendros, the unit her session is scoped to. */
  administrator: {
    session: signedIn(ana, almendros.externalOrganizationId),
    queries: anaQueries(almendros.externalOrganizationId),
    failures: adminFailures,
  },
} as const satisfies Record<string, FixtureWorld>;

export type WorldName = keyof typeof worlds;

/** The organization each unit's `ensureUnitAccess` answers with. */
export const organizationOfUnit: ReadonlyMap<string, string> = new Map(
  [almendros, mirador, bosque].map((unit) => [
    unit._id,
    unit.externalOrganizationId,
  ])
);

/** Lists the Administrador sees after switching the session into a unit. */
export const queriesForOrganization = (
  world: WorldName,
  organizationId: string | null
): FixtureWorld['queries'] | null =>
  world === 'chooseUnit' || world === 'administrator'
    ? anaQueries(organizationId)
    : null;
