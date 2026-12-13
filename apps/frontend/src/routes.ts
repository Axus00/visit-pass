import { Schema } from 'effect';
import { Command, Route, Router } from 'effect/ui';

/**
 * Every URL the app answers. `/signin`, `/signup`, `/callback`, `/signout` and
 * `/signout-callback` are fixed (WorkOS is configured with the last two).
 */
export const AppRoute = Route.union({
  Landing: Route.make('/'),
  SignIn: Route.make('/signin', {
    search: { returnTo: Schema.optional(Schema.String) },
  }),
  SignUp: Route.make('/signup', {
    search: { returnTo: Schema.optional(Schema.String) },
  }),
  Callback: Route.make('/callback', {
    search: { state: Schema.optional(Schema.String) },
  }),
  SignOut: Route.make('/signout'),
  SignOutCallback: Route.make('/signout-callback'),
  AppHome: Route.make('/app'),
  AppMemberships: Route.make('/app/membresias'),
  AppApartments: Route.make('/app/apartamentos'),
  AppSettings: Route.make('/app/ajustes'),
  Profile: Route.make('/app/perfil'),
  SandboxDefaultError: Route.make('/sandbox/default-error'),
  // PROTOTYPE (prototype/editar-autorizacion): throwaway edit prototype.
  SandboxPrototypeEditarAutorizacion: Route.make(
    '/sandbox/prototype-editar-autorizacion',
    { search: { variant: Schema.optional(Schema.String) } }
  ),
  NotFound: Route.make('/*'),
});
export type AppRoute = typeof AppRoute.Type;

export const AppNavigation = Router.navigable(AppRoute);

export const ProtectedRoute = AppRoute.subset([
  'SignOut',
  'AppHome',
  'AppMemberships',
  'AppApartments',
  'AppSettings',
  'Profile',
]);
export const PublicRoute = AppRoute.subset([
  'Landing',
  'SignIn',
  'SignUp',
  'Callback',
  'SignOutCallback',
  'SandboxDefaultError',
  'SandboxPrototypeEditarAutorizacion',
  'NotFound',
]);

/** Routes that require an authenticated session. */
export const isProtectedRoute = Schema.is(ProtectedRoute);

/** Navigates to an app URL held as text, such as a `returnTo`. */
export class NavigateToHref extends Command.Service<NavigateToHref>()(
  'app/NavigateToHref',
  {
    args: { href: Schema.String, replace: Schema.Boolean },
    success: Router.Outcome,
  }
) {
  static readonly layer = this.toLayer(
    Router.Router.useSync(
      (router) =>
        ({ href, replace }) =>
          router.navigate(href, { replace })
    )
  );
}
