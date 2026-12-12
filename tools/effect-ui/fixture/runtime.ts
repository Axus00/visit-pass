import * as Predicate from 'effect/Predicate';

/**
 * The in-browser fixture backend both renderer adapters read from. It keeps
 * the selected world, answers subscriptions and calls with typed values, logs
 * every boundary call and exposes `window.__visitPassFixture` for flow tests.
 *
 * Test-only: it refuses to start anywhere but a loopback host.
 */
import type {
  CallName,
  CallOutcome,
  FixtureCall,
  FixtureControl,
  FixtureSession,
  FixtureWorld,
  QueryName,
  QueryState,
} from './protocol';
import { FIXTURE_GLOBAL, FIXTURE_WORLD_GLOBAL } from './protocol';
import {
  type WorldName,
  defaultOutcomes,
  organizationOfUnit,
  queriesForOrganization,
  worlds,
} from './worlds';

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]']);

if (!LOOPBACK_HOSTS.has(window.location.hostname))
  throw new Error('Visit Pass fixtures only run on a loopback host.');

const requestedWorld = (window as unknown as Record<string, unknown>)[
  FIXTURE_WORLD_GLOBAL
];
const isKnownWorld = (value: unknown): value is WorldName =>
  typeof value === 'string' && Object.hasOwn(worlds, value);

if (!isKnownWorld(requestedWorld))
  throw new Error(
    `Set window.${FIXTURE_WORLD_GLOBAL} to one of: ${Object.keys(worlds).join(', ')}`
  );

const worldName: WorldName = requestedWorld;
const world: FixtureWorld = worlds[worldName];

let session: FixtureSession = world.session;
let queries: FixtureWorld['queries'] = world.queries;
let version = 0;
const listeners = new Set<() => void>();
const calls: FixtureCall[] = [];
const held = new Set<CallName>();
const armedFailures = new Set<CallName>();
const waiting = new Map<CallName, Array<() => void>>();

const notify = () => {
  version++;
  listeners.forEach((listener) => listener());
};

export const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** Increments whenever any boundary value changes; adapters key caches on it. */
export const getVersion = (): number => version;

export const getSession = (): FixtureSession => session;

/** A subscription the world does not answer stays loading. */
const LOADING = { _tag: 'Loading' } as const;

export const getQuery = <Name extends QueryName>(
  name: Name
): QueryState<Name> =>
  (queries[name] as QueryState<Name> | undefined) ?? LOADING;

const outcomeOf = (name: CallName, args: unknown): CallOutcome<CallName> => {
  const failure = world.failures?.[name];
  const shouldFail =
    armedFailures.delete(name) && Predicate.isNotUndefined(failure);
  if (shouldFail)
    return { _tag: 'Failure', error: failure } as CallOutcome<CallName>;

  const configured = world.outcomes?.[name] ?? defaultOutcomes[name];
  if (Predicate.isNotUndefined(configured))
    return configured as CallOutcome<CallName>;

  // Entering a unit answers that unit's organization, as the backend does.
  if (name === 'memberships:ensureUnitAccess') {
    const { residentialUnitId } = args as { residentialUnitId: string };
    const organizationId = organizationOfUnit.get(residentialUnitId);
    if (Predicate.isNotUndefined(organizationId))
      return {
        _tag: 'Success',
        value: organizationId,
      } as CallOutcome<CallName>;
  }

  return { _tag: 'Defect', message: `No fixture outcome for ${name}` };
};

/** Answers a mutation or action after any `hold` on it is released. */
export const call = async (
  name: CallName,
  args: unknown
): Promise<CallOutcome<CallName>> => {
  calls.push({ kind: 'call', name, args });
  notify();
  const outcome = outcomeOf(name, args);

  if (held.has(name))
    await new Promise<void>((resume) =>
      waiting.set(name, [...(waiting.get(name) ?? []), resume])
    );

  return outcome;
};

export const recordAuth = (name: string, args: unknown): void => {
  calls.push({ kind: 'auth', name, args });
  notify();
};

/** AuthKit re-scopes the session; the unit-scoped lists follow the new token. */
export const switchToOrganization = async (
  organizationId: string
): Promise<void> => {
  recordAuth('switchToOrganization', { organizationId });
  if (session._tag !== 'SignedIn') return;

  session = { ...session, organizationId };
  queries = queriesForOrganization(worldName, organizationId) ?? queries;
  notify();
};

const control: FixtureControl = {
  world: worldName,
  get calls() {
    return calls;
  },
  hold: (name) => {
    held.add(name);
  },
  release: (name) => {
    held.delete(name);
    const resumers = waiting.get(name) ?? [];
    waiting.delete(name);
    resumers.forEach((resume) => resume());
  },
  failNext: (name) => {
    armedFailures.add(name);
  },
  pendingCount: () =>
    [...waiting.values()].reduce((total, list) => total + list.length, 0),
};

(window as unknown as Record<string, unknown>)[FIXTURE_GLOBAL] = control;
