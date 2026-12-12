import { Outlet, createRootRouteWithContext } from '@tanstack/react-router';
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools';
import { useMediaQuery } from '@uidotdev/usehooks';
import type { ConvexReactClient } from 'convex/react';

export const Route = createRootRouteWithContext<{
  convex: ConvexReactClient;
}>()({
  component: RootLayout,
});

function RootLayout() {
  // Keep the devtools trigger clear of the mobile navigation.
  const hasSidebarSpace = useMediaQuery('(min-width: 64rem)');

  return (
    <>
      <Outlet />
      {hasSidebarSpace ? (
        <TanStackRouterDevtools position="bottom-right" />
      ) : null}
    </>
  );
}
