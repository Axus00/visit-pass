import './styles.css';

import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import { Router } from 'effect/ui';
import { BrowserHost, BrowserRouter } from 'effect/ui/html';

import { App } from './App.ts';
import { AppRoute } from './routes.ts';

const root = document.getElementById('root');

if (root === null) {
  throw new Error('Visit Pass needs a #root element to mount.');
}

// Platform Layers only: the root provides the session and its domain Layers.
const Main = BrowserHost.mount(App, Router.props(AppRoute), root).pipe(
  Layer.provide(BrowserRouter.layer({ routes: AppRoute }))
);

Layer.launch(Main).pipe(Effect.runFork);
