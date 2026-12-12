import * as Predicate from 'effect/Predicate';

import './styles.css';

import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import { Router } from 'effect/ui';
import { BrowserHost, BrowserRouter } from 'effect/ui/html';

import { App } from './App.ts';
import { AppRoute } from './routes.ts';

const root = document.getElementById('root');

if (Predicate.isNull(root)) {
  throw new Error('Visit Pass needs a #root element to mount.');
}

// Platform Layers only: the root provides the session and its domain Layers.
// History restore is off: a saved entry would hold one account's session and
// query results, and Back would draw them in whoever's session comes next,
// and reopen menus and dialogs. Every entry starts from `init`, as React did.
const Main = BrowserHost.mount(App, Router.props(AppRoute), root).pipe(
  Layer.provide(BrowserRouter.layer({ routes: AppRoute, restore: false }))
);

Layer.launch(Main).pipe(Effect.runFork);
