import type { WebSocketClient } from '@confect/js';
import { type Layer, Predicate, Schema, Stream } from 'effect';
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

import { GlobalSpinner, ToastRegion } from '@repo/ui';

import { ApartmentsFeaturesLive } from '#apartments/index';
import { appName } from '#domain/AppName';
import {
  SessionState,
  initialSessionState,
  isSessionAnonymous,
  sessionKey,
} from '#domain/Session';
import { MembershipsFeaturesLive } from '#memberships/index';
import { LandingPage } from '#pages/LandingPage';
import { ProfilePage } from '#pages/app/perfil/ProfilePage';
import { CallbackPage } from '#pages/callback/CallbackPage';
import { PlataformaPrototypePage } from '#pages/sandbox/prototype-plataforma/PlataformaPrototypePage';
import { SignInPage } from '#pages/signin/SignInPage';
import { SignOutCallbackPage } from '#pages/signout-callback/SignOutCallbackPage';
import { SignOutPage } from '#pages/signout/SignOutPage';
import { SignUpPage } from '#pages/signup/SignUpPage';
import { Session } from '#session/services/Session';
import {
  NotFoundScreen,
  RouteErrorScreen,
} from '#shell/components/RouteErrorScreen';
import { ResolvedTheme, Theme } from '#shell/theme/Theme';
import { UnitAccessScreen } from '#shell/unitAccess/UnitAccessScreen';
import type { WorkspaceSection } from '#shell/workspace/UnitWorkspace';

import { env } from './env.ts';
import {
  AppNavigation,
  AppRoute,
  ProtectedRoute,
  PublicRoute,
  isProtectedRoute,
} from './routes.ts';

export const AppMessage = UiSchema.TaggedEnum({
  ChangedRoute: { route: AppRoute },
  ChangedSession: { session: SessionState },
  ChangedViewport: { mobile: Schema.Boolean },
  ChangedTheme: { theme: ResolvedTheme },
  ClickedRetryRoute: {},
});
export type AppMessage = typeof AppMessage.Type;

const AppModel = Schema.Struct({
  route: AppRoute,
  session: SessionState,
  mobile: Schema.Boolean,
  theme: ResolvedTheme,
  routeAttempt: Schema.Finite,
});

/** `/sandbox` pages exist in development builds only. */
const isSandboxRoute = (route: AppRoute) =>
  route._tag === 'SandboxDefaultError' ||
  route._tag === 'SandboxPrototypePlataforma';

const redirectOf = (route: AppRoute, session: SessionState) => {
  const isHiddenSandbox = !env.DEV && isSandboxRoute(route);
  if (isHiddenSandbox)
    return [AppNavigation.Landing.replace().pipe(Command.asNoop)];

  const mustSignIn = isProtectedRoute(route) && isSessionAnonymous(session);
  if (!mustSignIn) return [];

  return [
    AppNavigation.SignIn.replace({
      search: { returnTo: AppRoute.print(route) },
    }).pipe(Command.asNoop),
  ];
};

const spinner = <M>(h: Html.H<M>) =>
  GlobalSpinner(h, { appName, message: 'Preparando tu espacio' });

/** Root component: guards protected routes and renders one page per route. */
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
    theme: 'light' as const,
    routeAttempt: 0,
  }),
  update: {
    ChangedRoute: ($, { route }) =>
      $.evolve({ route }).run(...redirectOf(route, $.model.session)),
    ChangedSession: ($, { session }) =>
      $.evolve({ session }).run(...redirectOf($.model.route, session)),
    ChangedViewport: ($, { mobile }) => $.evolve({ mobile }),
    ChangedTheme: ($, { theme }) => $.evolve({ theme }),
    ClickedRetryRoute: ($) =>
      $.model.route._tag === 'SandboxDefaultError'
        ? $.model
        : $.evolve({ routeAttempt: (attempt) => attempt + 1 }),
  },
  subscriptions: ({ model }) => [
    Router.subscription(AppRoute, model.route, (route) =>
      AppMessage.ChangedRoute({ route })
    ),
    Session.subscription((session) => AppMessage.ChangedSession({ session })),
    HtmlSubscription.onMediaQuery('(max-width: 767px)', (mobile) =>
      AppMessage.ChangedViewport({ mobile })
    ),
    Subscription.make(
      'theme',
      Stream.map(Theme.stateChanges, ({ resolved }) =>
        AppMessage.ChangedTheme({ theme: resolved })
      )
    ),
  ],
  head: () => [Head.title(appName), HtmlHead.lang('es')],
  view: (h, model) => {
    const { route } = model;
    const key = `${AppRoute.printPath(route)}#${model.routeAttempt}`;
    const fallback = () =>
      RouteErrorScreen(h, { onRetry: AppMessage.ClickedRetryRoute() });
    const isAuthenticated =
      model.session.workos._tag === 'SignedIn' &&
      model.session.convexAuthenticated === true;
    const signedIn = isAuthenticated ? model.session.workos : null;

    const page = (() => {
      if (isProtectedRoute(route)) {
        if (Predicate.isNull(signedIn)) return spinner(h);
        const { organizationId, user } = signedIn;
        // One key for every section, so switching sections keeps the
        // workspace and its subscriptions.
        const workspace = (section: WorkspaceSection) =>
          UnitAccessScreen(h, {
            key: `${AppRoute.AppHome.href()}#${model.routeAttempt}`,
            fallback,
            props: { organizationId, user, mobile: model.mobile, section },
          });
        return ProtectedRoute.match(route, {
          SignOut: () => SignOutPage(h, { key, fallback }),
          AppHome: () => workspace('home'),
          AppMemberships: () => workspace('memberships'),
          AppApartments: () => workspace('apartments'),
          AppSettings: () => workspace('settings'),
          Profile: () =>
            ProfilePage(h, { key, fallback, props: { organizationId, user } }),
        });
      }
      const isHiddenSandbox = !env.DEV && isSandboxRoute(route);
      if (isHiddenSandbox) return spinner(h);
      return PublicRoute.match(route, {
        Landing: () =>
          LandingPage(h, { authenticated: Predicate.isNotNull(signedIn) }),
        SignIn: (signIn) => SignInPage(h, signIn),
        SignUp: (signUp) => SignUpPage(h, signUp),
        Callback: (callback) =>
          CallbackPage(h, { key, fallback, props: callback.search }),
        SignOutCallback: () => SignOutCallbackPage(h, { key, fallback }),
        SandboxDefaultError: () =>
          RouteErrorScreen(h, {
            onRetry: AppMessage.ClickedRetryRoute(),
            debugMessage: 'Something went wrong',
          }),
        SandboxPrototypePlataforma: (prototype) =>
          PlataformaPrototypePage(h, {
            key: 'prototype-plataforma',
            props: { route: prototype, mobile: model.mobile },
          }),
        NotFound: () => NotFoundScreen(h),
      });
    })();

    return ToastRegion(h, {
      mobile: model.mobile,
      theme: model.theme,
      children: page,
    });
  },
});

/** Scopes the query cache to `<userId>:<organizationId>` so switches reset subscriptions. */
export const AppWithSessionCache = Component.provide(AppNoDeps, {
  key: (_props, model) => sessionKey(model.session) ?? 'anonymous',
  layer: () => Query.layer(),
});

/** Keeps long-lived services above the keyed query cache boundary. */
export const SessionHostNoDeps = Html.component({
  name: 'SessionHost',
  props: Schema.Struct({ route: AppRoute }),
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => AppWithSessionCache(h, { key: 'app', props: h.props }),
});

export const SessionHost = SessionHostNoDeps.pipe(
  Component.provide([
    Theme.layer,
    MembershipsFeaturesLive,
    ApartmentsFeaturesLive,
  ])
);

/**
 * The app over a session and its Convex connection: the browser passes the
 * live AuthKit client, and the build-time render of `/` one that never
 * resolves, so the page module reads no browser global.
 */
export const appWithSession = (
  session: Layer.Layer<Session | WebSocketClient.WebSocketClient>
) => SessionHost.pipe(Component.provide([session, Toaster.layer]));
