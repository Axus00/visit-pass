import type { AppRoute } from '#routes';
import type { Html } from 'effect/ui/html';

import { safeReturnToOrFallback } from '#domain/ReturnTo';
import { HostedAuthRedirect } from '#session/components/HostedAuthRedirect';

/** `/signin?returnTo=…`: hands off to AuthKit's hosted sign-in page. */
export const SignInPage = <M>(
  h: Html.H<M>,
  route: Extract<AppRoute, { readonly _tag: 'SignIn' }>
) =>
  HostedAuthRedirect(h, {
    key: 'signin',
    props: {
      mode: 'signIn',
      returnTo: safeReturnToOrFallback(route.search.returnTo),
    },
  });
