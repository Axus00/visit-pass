import type { AppRoute } from '#routes';
import type { Html } from 'effect/ui/html';

import { safeReturnToOrFallback } from '#domain/ReturnTo';
import { HostedAuthRedirect } from '#session/components/HostedAuthRedirect';

/** `/signup?returnTo=…`: hands off to AuthKit's hosted sign-up page. */
export const SignUpPage = <M>(
  h: Html.H<M>,
  route: Extract<AppRoute, { readonly _tag: 'SignUp' }>
) =>
  HostedAuthRedirect(h, {
    key: 'signup',
    props: {
      mode: 'signUp',
      returnTo: safeReturnToOrFallback(route.search.returnTo),
    },
  });
