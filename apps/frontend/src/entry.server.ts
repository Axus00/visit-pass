/**
 * The build-time render of `/`, the public landing page. `HtmlServerVite`
 * imports it in Node during `vite build` and writes `dist/index.html`;
 * `entry.ts` hydrates that page. Every other URL gets `app-shell.html`.
 */
import { Predicate } from 'effect';
import { layerHttp } from 'effect/ui/html/HtmlServerHttp';
import { document } from 'virtual:effect/ui/document';

import { Session } from '#session/services/Session';

import { appWithSession } from './App.ts';
import { env } from './env.ts';
import { AppRoute } from './routes.ts';

export default layerHttp(
  appWithSession(Session.layerUnresolved(env.VITE_CONVEX_URI)),
  {
    routes: AppRoute,
    document,
    // A view that fails or a Layer that is not ready in Node (`~status`)
    // answers 500, which fails `vite build` instead of shipping a page the
    // browser rebuilds.
    status: (_route, { failures, state }) => {
      const isDegraded =
        failures.length > 0 || Predicate.isNotUndefined(state['~status']);
      return isDegraded ? 500 : 200;
    },
  }
);

export const prerender = [AppRoute.Landing.href()];
