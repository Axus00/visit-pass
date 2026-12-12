/**
 * Test-only stand-in for the parts of `convex/react` the app itself imports,
 * aliased in by the React fixture build. No socket is ever opened: Convex auth
 * follows the fixture session, and data flows through `confect-react.ts`.
 */
import { type ReactNode, useSyncExternalStore } from 'react';

import * as Fixture from '../fixture/runtime';

export class ConvexReactClient {
  constructor(_address: string, _options?: unknown) {}
}

export function ConvexProviderWithAuth({ children }: { children: ReactNode }) {
  return children;
}

export function useConvexAuth() {
  const session = useSyncExternalStore(Fixture.subscribe, Fixture.getSession);
  const isLoading = session._tag === 'Loading';

  return {
    isLoading,
    isAuthenticated: session._tag === 'SignedIn',
    isRefreshing: false,
  };
}
