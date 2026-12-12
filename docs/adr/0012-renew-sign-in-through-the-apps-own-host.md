# Renew sign-in through the app's own host

With `devMode` off, AuthKit's browser client (`@workos-inc/authkit-js`) keeps the refresh token in memory and renews it through a cookie on `api.workos.com`. WorkOS sets that cookie only behind a custom Authentication API domain, which Visit Pass does not have. Every renewal therefore failed with `400 Missing refresh token.`, so each reload or new tab went to hosted AuthKit and back. PR previews avoided this with `devMode`, which leaves the refresh token in `localStorage`, where any page script can read it.

A built app now calls AuthKit's API on its own host. AuthKit's `apiHostname` is the page's host (with its port and `https` when it has them), so AuthKit sends its WorkOS calls there, and the host forwards `/user_management/*` to the backend's HTTP actions (`signInSessionRoutes.ts`):

- `POST /user_management/authenticate` exchanges the sign-in code, or renews, with WorkOS as a confidential client, using the deployment's `WORKOS_API_KEY`. The refresh token WorkOS returns goes into an `HttpOnly` cookie, `__Host-visit-pass-refresh-token` (`Secure`, `SameSite=Strict`, `Path=/`, no `Domain`), and is left out of the reply the page reads. A renewal reads the token from that cookie. A readable `workos-has-session` cookie holds only the client ID. On a page load it tells AuthKit that there is a session to renew.
- `GET /user_management/authorize` redirects to WorkOS's authorize endpoint, with the same query.
- `GET /user_management/sessions/logout` deletes both cookies, then redirects to WorkOS's logout, which ends the session.

The cookie is first-party: the browser sees it set by the app's own host, so third-party cookie rules don't apply. A reload or a new tab renews from it and opens signed in without leaving the app, and no page script can read the refresh token.

The backend calls WorkOS through the SDK it already uses, `@workos-inc/node/worker` (`authenticateWithCode` and `authenticateWithRefreshToken`), which runs in Convex's default runtime and sends the API key as `client_secret`. The SDK reads WorkOS's answer into camelCase, so the backend writes AuthKit's snake_case wire shape back and drops `oauth_tokens`, which AuthKit never reads. That client is built with `maxRetries: 0` and a 15-second timeout: AuthKit retries a renewal itself, and an SDK retry could send a refresh token that WorkOS has already rotated.

## Where the host forwards it

- **Production:** `apps/frontend/vercel.json` rewrites `/user_management/*` on `visit-pass-sandy.vercel.app` and `visit-pass-url-shortener1.vercel.app` to `energetic-jellyfish-676.convex.site`, the production deployment that the WorkOS production webhook points to (issue #17).
- **PR previews:** the workflow writes the same rewrite, pointing at the preview's own backend, into its prebuilt routes, and checks that the backend answers it.
- **`vite preview` in a worktree:** `preview.proxy` forwards the API to the worktree's `CONVEX_SITE_URL` on the dev server's port, which WorkOS already accepts as a redirect. Browsers treat `localhost` as a secure origin, so they keep the `Secure` cookie over plain HTTP there.
- **The dev server** keeps `devMode` on and the refresh token in `localStorage`, as before.

## Why it holds

- **CSRF.** The cookie is `SameSite=Strict` and host-only. The endpoint refuses a body that is not `application/json`, which a cross-origin page can send only after a CORS preflight that it never passes. It also refuses a request whose `Sec-Fetch-Site` is anything but `same-origin`, and any client ID but the deployment's `WORKOS_CLIENT_ID`. The sign-out endpoint refuses a request started by another site. The app's own `/signout` page still signs out whoever opens it.
- **Two tabs renewing at once.** AuthKit takes a lock across the origin's tabs before it renews, so renewals run one after another and each sends the cookie as the last one left it.
- **Sign-out.** It deletes both cookies before WorkOS ends the session, so the browser cannot renew, whatever WorkOS answers. Another open tab keeps its in-memory access token until it expires; its next renewal finds no cookie and goes to sign-in.
- **A dead session.** If WorkOS refuses a renewal, or the request carries no cookie, the backend deletes both cookies and answers as WorkOS would, so AuthKit signs the tab out. If WorkOS times out, rate-limits, returns a server error AuthKit retries (408, 429, 500, 502–504) or cannot be reached, the backend keeps the cookie and answers with a status AuthKit retries.

## Considered options

- **A WorkOS custom Authentication API domain.** It does the same with no code, but it is a paid add-on.
- **`devMode` everywhere**, as PR previews did. It is free, but the refresh token would sit in `localStorage`, readable by any script on the page.
- **A Vercel Function on the app's host** instead of a rewrite to the backend. It would need its own runtime, settings and tests beside the backend, which already holds `WORKOS_API_KEY` and `WORKOS_CLIENT_ID`.
- **A direct HTTP call to WorkOS** instead of the SDK. It would pass WorkOS's reply through untouched. The SDK was already a dependency that runs in the default runtime, so the backend keeps one way of calling WorkOS and maps the SDK's errors back to WorkOS's statuses.

## Consequences

- `vercel.json` names the production hosts and the backend deployment. A new production domain, or a move to another Convex deployment, means changing it there too. A host outside the list, such as a Vercel branch deployment, serves the page for `/user_management/*` and cannot sign in.
- When this was decided, the production hosts still served an older build that pointed at another Convex deployment. `energetic-jellyfish-676` had no HTTP actions deployed yet. Sign-in on those hosts works once a build from this change deploys the backend there with its WorkOS variables.
- On release, every open tab still runs the old build and goes through sign-in once. After that, users stay signed in until the WorkOS session ends.
- The refresh token travels with each request to the app's host, and through Vercel to the backend on a sign-in or renewal. The backend never logs it.
- A script injected into the app could still start a sign-in of its own and exchange the code with WorkOS directly, without the API key, because WorkOS documents no setting that forces this client to send its secret. This change protects the token the app holds, not every way a running script can get one.
