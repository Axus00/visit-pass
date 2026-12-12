// @vitest-environment node
import { assert, describe, it } from '@effect/vitest';
import * as Effect from 'effect/Effect';
import { Router } from 'effect/ui';
import { HtmlServer } from 'effect/ui/html';

import { Session } from '#session/services/Session';

import { appWithSession } from './App.ts';
import { AppRoute } from './routes.ts';

// `vite build` renders `/` in Node, where there is no document or window.
describe('The build-time render of the landing page', () => {
  it.effect('draws the signed-out landing page without a browser', () =>
    Effect.gen(function* () {
      const rendered = yield* HtmlServer.renderToHtml(
        appWithSession(Session.layerUnresolved('https://test.convex.cloud')),
        Router.props(AppRoute),
        { static: true }
      ).pipe(Effect.provide(Router.static({ routes: AppRoute, url: '/' })));

      assert.deepStrictEqual(rendered.failures, []);
      // A provided Layer that fails on the server is listed here, and the
      // browser would rebuild its subtree instead of adopting it.
      assert.isUndefined(rendered.state['~status']);
      assert.deepStrictEqual(rendered.state['~deferred'], []);
      assert.include(rendered.html, 'El control de acceso de tu Unidad');
      assert.include(rendered.html, 'Crear cuenta');
      assert.notInclude(rendered.html, 'Abrir la app');
      assert.include(rendered.htmlAttributes, 'lang="es"');
      assert.include(rendered.head, '<title');
    })
  );
});
