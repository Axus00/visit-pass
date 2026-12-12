/**
 * Test-only stand-in for `@workos-inc/authkit-react`, aliased in by the React
 * fixture build. Reports the fixture world's session and records the hosted
 * sign-in, sign-up and sign-out hand-offs instead of leaving for WorkOS.
 */
import { type ReactNode, useSyncExternalStore } from 'react';

import * as Fixture from '../fixture/runtime';

export function AuthKitProvider({ children }: { children: ReactNode }) {
  return children;
}

const signIn = (options?: unknown) => {
  Fixture.recordAuth('signIn', options ?? null);
  return Promise.resolve();
};
const signUp = (options?: unknown) => {
  Fixture.recordAuth('signUp', options ?? null);
  return Promise.resolve();
};
const signOut = (options?: unknown) => {
  Fixture.recordAuth('signOut', options ?? null);
};
const switchToOrganization = ({ organizationId }: { organizationId: string }) =>
  Fixture.switchToOrganization(organizationId);
const getAccessToken = () => Promise.resolve('fixture-access-token');

export function useAuth() {
  const session = useSyncExternalStore(Fixture.subscribe, Fixture.getSession);
  const isSignedIn = session._tag === 'SignedIn';

  return {
    isLoading: session._tag === 'Loading',
    user: isSignedIn ? session.user : null,
    organizationId: isSignedIn ? session.organizationId : null,
    role: null,
    roles: null,
    permissions: [],
    featureFlags: [],
    impersonator: null,
    signIn,
    signUp,
    signOut,
    switchToOrganization,
    getAccessToken,
  };
}
