/**
 * Test-only stand-in for `@workos-inc/authkit-js`, aliased in by the Effect UI
 * fixture build. `createClient` reports the fixture world's session to the
 * app's real `Session` service and records the hosted sign-in, sign-up and
 * sign-out hand-offs instead of leaving for WorkOS. Everything else is the
 * real package's.
 */
import type {
  OnRefreshResponse,
  User,
  createClient as liveCreateClient,
} from '@workos-inc/authkit-js';
import * as Predicate from 'effect/Predicate';

import type { FixtureSession } from '../fixture/protocol';
import * as Fixture from '../fixture/runtime';

export * from '@workos-inc/authkit-js';

type SignedIn = Extract<FixtureSession, { _tag: 'SignedIn' }>;
type CreateClientOptions = NonNullable<Parameters<typeof liveCreateClient>[1]>;
type Client = Awaited<ReturnType<typeof liveCreateClient>>;

/** AuthKit's `User` for the fixture's; the fixture never sets the dates it omits. */
const toUser = ({ user }: SignedIn): User => ({
  object: 'user',
  id: user.id,
  email: user.email,
  emailVerified: user.emailVerified,
  profilePictureUrl: user.profilePictureUrl,
  firstName: user.firstName,
  lastName: user.lastName,
  lastSignInAt: null,
  externalId: undefined,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
});

const signedInSession = (): SignedIn | null => {
  const session = Fixture.getSession();
  return session._tag === 'SignedIn' ? session : null;
};

/** Resolves once the world's session has left `Loading`, as AuthKit's initialisation does. */
const settled = () =>
  new Promise<void>((resolve) => {
    if (Fixture.getSession()._tag !== 'Loading') return resolve();
    const unsubscribe = Fixture.subscribe(() => {
      if (Fixture.getSession()._tag === 'Loading') return;
      unsubscribe();
      resolve();
    });
  });

/** Only the fields the app reads; the rest of a refresh never reaches it. */
const refreshOf = (session: SignedIn) =>
  ({
    user: toUser(session),
    organizationId: session.organizationId ?? undefined,
    accessToken: 'fixture-access-token',
  }) as unknown as OnRefreshResponse;

export const createClient = async (
  _clientId: string,
  options?: CreateClientOptions
): Promise<Client> => {
  await settled();

  // AuthKit reports the session's user and Organization on every refresh,
  // the first one included, which is how the app learns the Organization.
  const report = () => {
    const session = signedInSession();
    if (Predicate.isNotNull(session)) options?.onRefresh?.(refreshOf(session));
  };
  let lastOrganization = signedInSession()?.organizationId ?? null;
  const unsubscribe = Fixture.subscribe(() => {
    const organizationId = signedInSession()?.organizationId ?? null;
    if (organizationId === lastOrganization) return;
    lastOrganization = organizationId;
    report();
  });
  report();

  const client = {
    signIn: (signInOptions?: unknown) => {
      Fixture.recordAuth('signIn', signInOptions ?? null);
      return Promise.resolve();
    },
    signUp: (signUpOptions?: unknown) => {
      Fixture.recordAuth('signUp', signUpOptions ?? null);
      return Promise.resolve();
    },
    signOut: (signOutOptions?: unknown) => {
      Fixture.recordAuth('signOut', signOutOptions ?? null);
    },
    switchToOrganization: ({ organizationId }: { organizationId: string }) =>
      Fixture.switchToOrganization(organizationId),
    getAccessToken: () => Promise.resolve('fixture-access-token'),
    getUser: () => {
      const session = signedInSession();
      return Predicate.isNull(session) ? null : toUser(session);
    },
    dispose: unsubscribe,
  };

  return client as unknown as Client;
};
