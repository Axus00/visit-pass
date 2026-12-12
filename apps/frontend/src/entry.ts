import * as Predicate from 'effect/Predicate';

import './styles.css';

import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import { type Renderer, Router } from 'effect/ui';
import { BrowserHost, BrowserRouter, HtmlHydrate } from 'effect/ui/html';

import { Session, liveAuthKit } from '#session/services/Session';

import { appWithSession } from './App.ts';
import { env } from './env.ts';
import { AppRoute } from './routes.ts';

const root = document.getElementById('root');

if (Predicate.isNull(root)) {
  throw new Error('Visit Pass needs a #root element to mount.');
}

const App = appWithSession(
  Session.layerLive({
    convexUrl: env.VITE_CONVEX_URI,
    authKit: liveAuthKit({
      clientId: env.VITE_WORKOS_CLIENT_ID,
      location: window.location,
      isDevServer: env.DEV,
    }),
  })
);

// The build prerenders `/` with its state in `#state` (`entry.server.ts`);
// the app shell every other URL gets has none, so the app mounts there.
const prerenderedState = document.getElementById('state');
const props = Router.props(AppRoute);
const page = Predicate.isNull(prerenderedState)
  ? BrowserHost.mount(App, props, root)
  : HtmlHydrate.hydrate(
      App,
      props,
      root,
      JSON.parse(prerenderedState.textContent ?? '') as Renderer.State
    );

// Platform Layers only: the root provides the session and its domain Layers.
// History restore is off: a saved entry would hold one account's session and
// query results, and Back would draw them in whoever's session comes next,
// and reopen menus and dialogs. Every entry starts from `init`, as React did.
const Main = page.pipe(
  Layer.provide(BrowserRouter.layer({ routes: AppRoute, restore: false }))
);

Layer.launch(Main).pipe(Effect.runFork);
