# Prerender the landing page at build time

The landing page at `/` was a blank page until the app's JavaScript loaded and mounted. Now `vite build` renders it with `effect/ui/html/HtmlServerVite`, and the browser hydrates that markup instead of drawing it again. Every other route stays the client-only app.

- **Two pages.** `apps/frontend/index.html` is the template the build renders `/` into (`<!--app-html-->` in `#root`). `apps/frontend/app-shell.html` has an empty root and serves every other URL. Both load `src/entry.ts`, which hydrates when the page carries the `#state` script and mounts when it doesn't. The two files keep the same inline theme script, so the stored theme applies before first paint on both.
- **The server entry.** `src/entry.server.ts` serves `App` with `HtmlServerHttp.layerHttp` and lists `/` in `prerender`. It answers 500 when a view fails or a provided Layer isn't ready (`~status`), and the build fails, rather than ship a page the browser rebuilds.
- **No browser globals in Node.** `App.ts` takes its session Layer as an argument (`appWithSession`). The browser passes the live AuthKit client, which reads `window.location`. The build passes `Session.layerUnresolved`: a session that stays `Loading`, over a disabled Convex client that opens no connection. `Theme.layer` leaves the theme at its initial value when there is no document.
- **The session is unknown at build time.** The page is prerendered as a signed-out visitor sees it: "Iniciar sesión", "Crear cuenta" and the invitation hint. Once AuthKit answers in the browser, a signed-in visitor's actions swap to "Abrir la app". The SPA already drew the signed-out page while AuthKit loaded, so this is the same swap, a little earlier. The developer chose this over hiding the actions until the session resolves, and over a neutral "Entrar" link.
- **Routing.** Hosts serve `index.html` for `/` and rewrite every other path to `/app-shell.html`: `vercel.json` and the PR-preview routes keep their `/user_management/*` rewrites first (ADR 0012), and a `vite preview` middleware does the same after Vite's own page fallback.
- **The dev server** doesn't load the plugin and stays a client-only SPA: `/` mounts into `index.html`'s root as before. Use `vite build` with `vite preview` to see the prerendered page.

## Considered options

- **Rendering every route on the server.** Every other route needs the session, which a build cannot know. It would also need a running server instead of static files.
- **Rendering `/` with the dev server too.** The plugin then answers every page request in dev, so each route would render on the server in dev and not in production.
- **Keeping one HTML file.** The prerendered landing page would then be every route's fallback, and `/app` would load the landing markup before the app replaced it.

## Consequences

- The fixture build in `tools/effect-ui` prerenders `/` as well. Its WorkOS and Convex adapters need a browser window, so they replace the real packages in the client bundle only.
- A Layer provided above the landing page has to build in Node. A browser-only one fails the build with `Prerendering / answered 500`. Guard it as `Theme.layer` does, or pass it in from `entry.ts`.
- Visual or copy changes to the landing page need a new build to reach `/`.
