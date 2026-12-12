import * as Effect from 'effect/Effect';
import * as Schema from 'effect/Schema';
import { Command, Route, Router } from 'effect/ui';

/**
 * Every URL the app answers, as the React app's TanStack routes had them.
 * `/signin`, `/signup`, `/callback`, `/signout` and `/signout-callback` are
 * fixed: WorkOS is configured with the last two. `returnTo` stays a plain
 * string here; pages accept it only when `isSafeReturnTo`, else `/app`.
 *
 * - `SignOut`, `AppHome` and `Profile` need a session: the root sends an
 *   anonymous visitor to `/signin?returnTo=<this URL>`.
 * - The sandbox routes exist only in development; production sends them to `/`.
 */
export const AppRoute = Route.union({
  Landing: Route.make('/'),
  SignIn: Route.make('/signin', {
    search: { returnTo: Schema.optional(Schema.String) },
  }),
  SignUp: Route.make('/signup', {
    search: { returnTo: Schema.optional(Schema.String) },
  }),
  // WorkOS echoes the sign-in `state` here as JSON. AuthKit strips `code`
  // and `state` from the address bar after the exchange; the route keeps
  // what it parsed at mount.
  Callback: Route.make('/callback', {
    search: { state: Schema.optional(Schema.String) },
  }),
  SignOut: Route.make('/signout'),
  SignOutCallback: Route.make('/signout-callback'),
  AppHome: Route.make('/app'),
  Profile: Route.make('/app/perfil'),
  SandboxDefaultError: Route.make('/sandbox/default-error'),
  SandboxFoundation: Route.make('/sandbox/foundation'),
  NotFound: Route.make('/*'),
});
export type AppRoute = typeof AppRoute.Type;

/** Navigation Commands for the app's routes, as `AppNavigation.<Tag>.push()`. */
export const AppNavigation = Router.navigable(AppRoute);

/** Routes that need a session: the root's gate guards them. */
export const isProtectedRoute = (route: AppRoute): boolean =>
  route._tag === 'SignOut' ||
  route._tag === 'AppHome' ||
  route._tag === 'Profile';

/**
 * Navigates to an app URL given as text, such as a `returnTo`. Map the
 * outcome with `Command.asNoop`: the root follows the route change.
 */
export class NavigateToHref extends Command.Service<NavigateToHref>()(
  'app/NavigateToHref',
  {
    args: { href: Schema.String, replace: Schema.Boolean },
    success: Router.Outcome,
  }
) {
  static readonly layer = this.toLayer(
    Effect.map(
      Router.Router,
      (router) =>
        ({ href, replace }) =>
          router.navigate(href, { replace })
    )
  );
}
