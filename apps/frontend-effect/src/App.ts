import * as Schema from 'effect/Schema';
import * as Stream from 'effect/Stream';
import {
  Command,
  Component,
  Head,
  Query,
  Router,
  Subscription,
  UiSchema,
} from 'effect/ui';
import { Html, HtmlHead, HtmlSubscription } from 'effect/ui/html';
import { Toaster } from 'effect/ui/kit';

import { GlobalSpinner, ToastRegion } from '@repo/ui/effect';

import { appName } from './domain/AppName.ts';
import {
  SessionState,
  initialSessionState,
  isSessionAnonymous,
  isSessionAuthenticated,
  sessionKey,
} from './domain/Session.ts';
import { env } from './env.ts';
import { LandingPage } from './pages/LandingPage.ts';
import { AppPage } from './pages/app/AppPage.ts';
import { ProfilePage } from './pages/app/perfil/ProfilePage.ts';
import { CallbackPage } from './pages/callback/CallbackPage.ts';
import { FoundationProbePage } from './pages/sandbox/foundation/FoundationProbePage.ts';
import { SignInPage } from './pages/signin/SignInPage.ts';
import { SignOutCallbackPage } from './pages/signout-callback/SignOutCallbackPage.ts';
import { SignOutPage } from './pages/signout/SignOutPage.ts';
import { SignUpPage } from './pages/signup/SignUpPage.ts';
import { AppNavigation, AppRoute, isProtectedRoute } from './routes.ts';
import { Session, liveAuthKit } from './session/services/Session.ts';

export const AppMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute },
  ChangedSession: { session: SessionState },
  ChangedViewport: { mobile: Schema.Boolean },
});
export type AppMessage = typeof AppMessage.Type;

const AppModel = Schema.Struct({
  route: AppRoute,
  session: SessionState,
  mobile: Schema.Boolean,
});
type AppModel = typeof AppModel.Type;

const isSandboxRoute = (route: AppRoute) =>
  route._tag === 'SandboxDefaultError' || route._tag === 'SandboxFoundation';

/** Protected routes need a session; the probe does too. */
const needsSession = (route: AppRoute) =>
  isProtectedRoute(route) || route._tag === 'SandboxFoundation';

/**
 * Where the model must go instead: `/signin?returnTo=<this URL>` for an
 * anonymous visitor on a protected page, `/` for a sandbox page in production.
 */
const redirectOf = (model: AppModel) => {
  const isSandboxInProduction = !env.DEV && isSandboxRoute(model.route);
  if (isSandboxInProduction)
    return [AppNavigation.Landing.replace().pipe(Command.asNoop)];

  const mustSignIn =
    needsSession(model.route) && isSessionAnonymous(model.session);
  if (!mustSignIn) return [];

  return [
    AppNavigation.SignIn.replace({
      search: { returnTo: AppRoute.print(model.route) },
    }).pipe(Command.asNoop),
  ];
};

const spinner = <M>(h: Html.H<M>) =>
  GlobalSpinner(h, { appName, message: 'Preparando tu espacio' });

/**
 * The root holds the route and the session. Protected pages render only once
 * the session is authenticated; until then the global spinner shows, and an
 * anonymous visitor is sent to `/signin`.
 */
export const AppNoDeps = Html.component({
  name: 'App',
  props: Schema.Struct({ route: AppRoute }),
  model: AppModel,
  message: AppMessage,
}).make({
  init: ($) => ({
    route: $.props.route,
    session: initialSessionState,
    mobile: false,
  }),
  update: {
    ChangedRoute: ($, { route }) => {
      const next = $.evolve({ route });
      return next.run(...redirectOf(next.model));
    },
    ChangedSession: ($, { session }) => {
      const next = $.evolve({ session });
      return next.run(...redirectOf(next.model));
    },
    ChangedViewport: ($, { mobile }) => $.evolve({ mobile }),
  },
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) =>
      AppMessage.ChangedRoute({ route })
    ),
    Subscription.make(
      'session',
      Stream.map(Session.stateChanges, (session) =>
        AppMessage.ChangedSession({ session })
      )
    ),
    HtmlSubscription.onMediaQuery('(max-width: 767px)', (mobile) =>
      AppMessage.ChangedViewport({ mobile })
    ),
  ],
  head: () => [Head.title(appName), HtmlHead.lang('es')],
  view: (h, model) => {
    const { route } = model;
    const key = AppRoute.printPath(route);
    const isGated =
      needsSession(route) && !isSessionAuthenticated(model.session);
    const isHiddenSandbox = !env.DEV && isSandboxRoute(route);

    const page =
      isGated || isHiddenSandbox
        ? spinner(h)
        : AppRoute.match(route, {
            Landing: () => LandingPage(h),
            SignIn: (signIn) => SignInPage(h, signIn),
            SignUp: (signUp) => SignUpPage(h, signUp),
            Callback: (callback) =>
              CallbackPage(h, {
                key,
                props:
                  callback.search.state === undefined
                    ? {}
                    : { state: callback.search.state },
              }),
            SignOut: () => SignOutPage(h, { key }),
            SignOutCallback: () => SignOutCallbackPage(h, { key }),
            AppHome: () => AppPage(h),
            Profile: () => ProfilePage(h),
            SandboxDefaultError: () => spinner(h),
            SandboxFoundation: () => FoundationProbePage(h, { key }),
            NotFound: () => h.p.children('Not Found'),
          });

    return ToastRegion(h, {
      mobile: model.mobile,
      theme: 'light',
      children: page,
    });
  },
});

/**
 * The query cache is keyed by the session (user and Organization): a switch
 * disposes every subscription of the old one, and the pages below remount
 * with an empty cache, as the React app remounted them behind its spinner.
 */
export const AppWithSessionCache = Component.provide(AppNoDeps, {
  key: (_props, model) => sessionKey(model.session) ?? 'anonymous',
  layer: () => Query.layer(),
});

/**
 * Owns the page's session for the life of the mount. It sits above `App`
 * because a keyed provide rebuilds every Layer of its own component: on the
 * same component, a session change would rebuild the session it follows.
 */
export const SessionHost = Html.component({
  name: 'SessionHost',
  props: Schema.Struct({ route: AppRoute }),
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    AppWithSessionCache(h, { key: 'app', props: { route: h.props.route } }),
});

/** The app over the live AuthKit client and Convex connection. */
export const App = SessionHost.pipe(
  Component.provide([
    Session.layerLive({
      convexUrl: env.VITE_CONVEX_URI,
      authKit: liveAuthKit({
        clientId: env.VITE_WORKOS_CLIENT_ID,
        redirectUri: `${window.location.origin}/callback`,
        devMode: env.VITE_PR_PREVIEW === 'true' ? true : undefined,
      }),
    }),
    Toaster.layer,
    Router.Replace.layer,
  ])
);
