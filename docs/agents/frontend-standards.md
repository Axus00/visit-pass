# Frontend Standards

The web app (`apps/frontend`) is a Vite SPA rendered with `effect/ui` and `effect/ui/html`. It has no React. Read the installed Effect UI guides before writing UI code: `apps/frontend/node_modules/effect/ai-docs/src/90_ui/**/LLMS.md` (basics, composition, data, state, forms, browser, routing, testing, kit).

## Layout and imports

- `src/entry.ts` hydrates the landing page that `vite build` prerenders at `/` from `src/entry.server.ts`, mounts `App` with `BrowserHost.mount` on every other route (`app-shell.html`), and gives both `BrowserRouter.layer` with `restore: false` ([ADR 0013](../adr/0013-prerender-the-landing-page-at-build-time.md)). History restore would save each entry's Models and query results in `history.state`. Back would then draw one account's data in the next account's session, and reopen menus and dialogs. Every entry starts from `init`. `src/App.ts` holds the route, the session, the viewport and the theme, and draws one page per route. Everything `App` builds on the way to `/` runs in Node at build time, so it reads no browser global at import or while building its Layers; browser-only services come in from `entry.ts`.
- Code lives in slices: `src/shell` (frame, theme, unit access, workspace), `src/memberships`, `src/apartments`, `src/session` (AuthKit and Convex), `src/domain` (pure models shared by slices, such as `UnitAccess`), `src/common` (view parts, toasts, subscriptions and test fakes that more than one slice uses), and `src/pages/<route>` for route pages.
- A part moves to `src/common` once a second slice uses it; a slice never imports another slice's `components/` for shared form or page parts.
- Inside a slice, split by role: `components/`, `commands/`, `queries/`, `domain/`, and `testing/` for test-only fakes that the app never imports.
- Import app code through the `#*` alias (`#memberships/queries/MyAccess`, `#domain/Session`). Within a folder, use relative `./File.ts` imports.
- A slice that draws into another slice's screen does it through a `Feature.Service` contract (`src/shell/workspace/WorkspaceFeatures.ts`), and its `index.ts` exports the Layer that binds its components to those contracts (`MembershipsFeaturesLive`, `ApartmentsFeaturesLive`). `App.ts` provides those Layers on `SessionHost`.
- Shared views, class maps and icons come from `@repo/ui`. Lint rejects React, TanStack, Base UI, Sonner, `lucide-react`, `convex/react` and `@confect/react` imports.

## Backend-derived types

- Frontend-owned types are reserved for presentation-only state that has no backend representation; every persisted entity and function payload type is inferred from the backend.
- For Confect functions, infer arguments, decoded returns, and typed errors with `Ref.Args`, `Ref.Returns`, and `Ref.Error` from the generated `@repo/backend/refs` tree. Use the backend's schemas (`@repo/backend/shared/*`, `Id(...)` from `@repo/backend/id`) when a model or message field carries a backend value.
- Infer persisted documents from generated document types such as `UsersDoc` from `@repo/backend/docs`, or with Convex's generated `Doc<'tableName'>` where the generated data model is available.
- Infer an operation's document ID from that operation's function arguments; otherwise use the generated `Id<'tableName'>`.

## Components

- A component is `Html.component({ name, props, model, message, events?, queries? }).make({ init, update, subscriptions?, view })`. Props, models and messages are Schemas, so they stay serialisable and testable.
- Messages are `UiSchema.TaggedEnum` members named in the past tense (`ClickedSave`, `ChangedEmail`, `SettledInvite`). Events a parent hears are past-tense too (`Closed`, `Picked`).
- Export a `…NoDeps` component for tests when the component provides Layers, and the provided one (`NoDeps.pipe(Component.provide([...]))`) for the app.
- `view` stays pure. Browser APIs reach a component through subscriptions (`HtmlSubscription.onMediaQuery`), mounts or Commands, never from `view`.
- Keep long-lived services (the session, the theme, feature contracts) on `SessionHost` or above. A keyed `Component.provide` rebuilds every Layer on its component when the key changes.

## Routing

- `src/routes.ts` declares every URL in one `Route.union`. URLs are part of the product: `/signin`, `/signup`, `/callback`, `/signout`, `/signout-callback` are fixed, and WorkOS is configured with the last two.
- Links are anchors with `AppRoute.X.href(...)`; the browser router handles same-origin clicks, back, forward and reloads.
- Navigate from code with `AppNavigation.X.push(...)` / `.replace(...)` Commands, or `NavigateToHref` for a URL held as text, such as a `returnTo`. Accept a `returnTo` only through `isSafeReturnTo`.
- A route that needs a session goes in `isProtectedRoute`. The root shows the global spinner until the session is authenticated and sends an anonymous visitor to `/signin?returnTo=<url>`.
- A page that watches queries is called from `App.ts` with `{ key, fallback }`. A dead live query fails the page, the fallback draws the route error screen, and "Intentar de nuevo" rekeys the page so it subscribes again. Do not branch on defects in views.

## Data

- Read live data with one `Query.StreamService` per backend query, in the slice that owns it, built from `liveResult(ref)` and `follow(ref, toArgs)` in `#session/services/Confect`. A query's value is `AsyncResult<Result<Returns, TypedError>>`: `Initial` is loading, `Result.Failure` is a typed error the view shows, and an untyped failure fails the page.
- Return `undefined` from a query's `args` to disable it, for example while the session has no Organization.
- Write with `Confect.mutation` / `Confect.action` inside a `Command.Service` whose `static layer` captures `WebSocketClient`. Use `h.isRunning(CommandName)` when only the view needs to disable a simple control. For independent rows, group the command by row ID and pass the same ID to `h.isRunning`.
- Keep `pending` in the model when `update` must ignore a second submission, including keyboard submissions and confirmations. Set it when issuing the command, guard the handler, and clear it on settlement.
- Anything that must outlive the component that started it (an Organization switch, a navigation, a toast) runs inside the Command body, made uninterruptible, and does not rely on a settle message.

## Forms

- Use `effect/ui`'s `Validation` with `mode: 'onSubmit'`. The model holds the form state and `pending`; `submit` then `validate(form).value` gates the call, and `validate(form).fields[name]` draws the messages.
- Check backend rules with the backend's schema (`Validation.Rule.fromSchema(Dto.fields.x, message)`), keep the Spanish messages, trim values before the call, and make no call for an invalid submit.
- Keep the browser's own `type="email"` check: do not set `novalidate`. Mark required fields with `aria-required` and the visible asterisk, not the `required` attribute.
- Dialog forms autofocus the first field, submit on Enter or Ctrl+Enter, close and discard their values on Escape, and stay open with their values when the backend refuses.

## Tailwind class values

- Copy classes and `data-slot` attributes from `@repo/ui`'s class maps (`buttonVariants`, `dialogClasses`, `menuClasses`, …); the shared stylesheet selects on them. Pass a variant's classes through `cn` even alone, as the React `Button` did: `buttonVariants` lists `border-transparent` before the variant's own border color, and only `tailwind-merge` drops the earlier one.
- Wrap Tailwind class strings declared outside a `.class(...)` call with the `tw` tagged template or compose them with `cn` from `@repo/ui`, so editor autocomplete and formatting can detect them.

## Toast notifications

- Raise success and failure feedback from Commands through the kit `Toaster` service (`showToast` / `failureToast`), with the backend error's formatted Spanish text. `ToastRegion` on the root draws them. Its viewport is a popover in the top layer, so `@repo/ui/toasts.css` resets the browser's popover box and hides its `::backdrop` after Sonner's rules. Disable the action while it runs, and show a pending toast only when the interface gives no other pending feedback.

## Overlays and mobile

- Menus, selects, tabs, dialogs and toggle groups are the `effect/ui/kit` headless widgets drawn with `@repo/ui`'s class maps. Draw a menu's or select's positioner only while the widget is `open || mounted`, so a closed popup leaves the page.
- Draw a single-choice select with `OptionSelect` (`#common/components/OptionSelect`). Its trigger prevents the default of `mousedown`: the kit opens on `mousedown` and focuses the popup, and the browser's own focus of the trigger would then close a popup aligned with it. Keyboard opening is unaffected.
- A tab panel that is leaving carries `data-ending-style:hidden`, so only the chosen section is on screen while the kit ends the old one's exit.
- A dialog the user opens and closes in place stays drawn with an `open` prop, so closing plays its exit; reset its values when it closes.
- `AppModel.mobile` follows `(max-width: 767px)`. Pass it down as a prop: on mobile, dialogs draw as bottom sheets (`sheetClasses`, side `bottom`).
- Overlay footers that contain actions must include mobile navigation and safe-area bottom clearance (`env(safe-area-inset-bottom)`).
- Keep the form body scrollable while its action footer remains reachable.

## Tests

- Scene tests (`*.scene.test.ts`) drive one component with `HtmlScene`; play tests (`*.play.test.ts`) mount screens with `HtmlPlay` over `TestHost.layer()` and `Router.memory(...)`. Assert through roles, labels and visible Spanish text.
- Fake the backend with the test `WebSocketClient` in `#common/testing/FakeConvex` and a `Session.of(...)`; never ship a fake in the app.
- `tools/effect-ui` builds the real app against a fixture backend (`--mode fixture`) for the screenshot comparison and the browser flows. Run them after UI changes.
