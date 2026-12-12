# Visit Pass migration checks

The migration ran the Claude Workflow in [visit-pass-effect-ui.js](../../.claude/workflows/visit-pass-effect-ui.js) in a provisioned linked checkout on `feat/effect-ui-migration`. The original application is the tree at `2d6eda4f11468297fb8dd5004763d6c7e5a526c5`. The one-time workflow starts from the original React app with the verification tooling at `a19ffef`. On the migrated branch use the standalone checks below. The workflow permits two retries for incomplete foundation or integration work. Mobile verification uses Chromium emulation. Physical-device testing is separate.

## Fixture build

The screenshots and flows run the real app, every view, style and hook, in a test-only Vite build. Only the two boundaries that leave the browser are replaced, WorkOS AuthKit and Confect, and both answer from the same typed demo data.

- [fixture/protocol.ts](./fixture/protocol.ts) types what each boundary hands the UI, inferred from `@repo/backend/refs`.
- [fixture/worlds.ts](./fixture/worlds.ts) holds the deterministic worlds: sessions, decoded query results, call outcomes and typed failures, with timestamps pinned to the capture clock and no profile pictures.
- [fixture/runtime.ts](./fixture/runtime.ts) is the in-browser backend. It refuses any host but loopback, logs every boundary call and exposes `window.__visitPassFixture` (`calls`, `hold`, `release`, `failNext`, `pendingCount`) to the flow tests.
- [effect/](./effect) maps that runtime onto the Effect UI app's two boundary packages, `@workos-inc/authkit-js` (`createClient`) and `@confect/js` (`WebSocketClient.layer`), so the app's own entry, `Session` service and views run unchanged. Its `vite.config.mts` builds only with `--mode fixture`, with inert public env values, into `.cache/effect-ui/effect-fixture-dist`. The production build never imports anything under `tools/`.
- The React adapters that built the original app (`react/`) were removed with React at the cutover. They live at the sealed fixture commit, which the baseline rebuild below archives; scenarios, flows and worlds are the same for both renderers.
- [scenarios.mjs](./scenarios.mjs) drives each scene through roles, accessible names and visible Spanish text and asserts its state; [flows.test.mjs](./flows.test.mjs) covers inputs, keyboard, confirmations, pending states, typed failures, URLs and boundary calls.

From the repo root, start the candidate preview on `127.0.0.1:4317`. Keep it running through the screenshot comparison.

```sh
(cd apps/frontend && pnpm exec vite build --config ../../tools/effect-ui/effect/vite.config.mts --mode fixture)
(cd apps/frontend && pnpm exec vite preview --config ../../tools/effect-ui/effect/vite.config.mts --mode fixture)
```

Once Vite reports the local URL, run the following in a second terminal from the repo root.

```sh
ORIGIN=http://127.0.0.1:4317
pnpm exec tsc -p tools/effect-ui/tsconfig.json
VISIT_PASS_FIXTURE_ORIGIN="$ORIGIN" node --test --test-concurrency=1 tools/effect-ui/flows.test.mjs
```

## Capture contract

Use Node 24.22.2, pnpm 12.5.1, the locked Playwright Chromium build and the same host fonts throughout. Install the browser with `pnpm exec playwright install chromium` if needed. The test-only service adapters must never become a production auth bypass. The driver exports `openScene(page, origin, scene)` and must exercise the rendered app with deterministic demo data, confirm the expected state and wait for any transitions. All cases come from [matrix.mjs](./matrix.mjs). Every case uses an isolated browser context with fixed time, locale, timezone and theme. Viewports are 1440 × 1000 and 390 × 844 CSS pixels.

For a fresh checkout of the migrated branch, use **Rebuild the original baseline** below before running the candidate checks. Only the original React fixture checkout can create the initial seal. With its server at `ORIGIN`, the original commands were as follows.

```sh
set -e
node --test tools/effect-ui/pixels.test.mjs
node tools/effect-ui/capture.mjs before "$ORIGIN"
node tools/effect-ui/capture.mjs repeat "$ORIGIN"
node tools/effect-ui/pixels.mjs repeat
sha256sum .cache/effect-ui/baseline.json
```

After rebuilding and starting the candidate fixture server, set `ORIGIN` to its loopback origin. Recheck the recorded seal and run both commands together to ensure a failed capture never reuses stale results.

```sh
node tools/effect-ui/capture.mjs after "$ORIGIN" &&
  node tools/effect-ui/pixels.mjs after
```

Open `.cache/effect-ui/after-report/index.html` to compare full-size before, after, and highlighted differences. The machine-readable report is `results.json` in the same folder. A missing, malformed, resized or changed PNG fails verification. The comparator checks every RGBA channel. Never refresh a baseline from the candidate. Run the live WorkOS and Convex journeys separately from these controlled screenshots. No provider-hosted sign-in, credentials or real user data belong in the gallery.

## Rebuild the original baseline

The original fixture build is stored in git history. The SHA-256 of the sealed baseline manifest is `407ec3be6813ea054e34715e5e410017fe2650b69d058cc17b3d6f1513721e66`. Keep the original fixture commit available when sharing the branch. To reconstruct the baseline in a fresh checkout, run the following block, then run the candidate checks above.

Every `tools/effect-ui/react/` path below is inside `$SCRATCH`, the archive of that commit, which still has the React app and its adapters; this checkout no longer does.

```sh
set -e
FIXTURE_COMMIT=0320f979ae2032923818b8535d8a7922ab7ab494
mkdir -p .cache/effect-ui
SCRATCH=$(mktemp -d .cache/effect-ui/baseline-src.XXXXXX)
git archive "$FIXTURE_COMMIT" | tar -x -C "$SCRATCH"
git -C "$SCRATCH" init -q
(cd "$SCRATCH" && pnpm install --frozen-lockfile)
(cd "$SCRATCH/apps/frontend" && pnpm exec vite build --config ../../tools/effect-ui/react/vite.config.mts --mode fixture)
(cd "$SCRATCH/apps/frontend" && VISIT_PASS_FIXTURE_PORT=4318 pnpm exec vite preview --config ../../tools/effect-ui/react/vite.config.mts --mode fixture) &
curl --silent --show-error --fail --retry 10 --retry-connrefused --retry-delay 1 http://127.0.0.1:4318/ >/dev/null
(cd "$SCRATCH" && node tools/effect-ui/capture.mjs before http://127.0.0.1:4318)
(cd "$SCRATCH" && node tools/effect-ui/capture.mjs repeat http://127.0.0.1:4318 && node tools/effect-ui/pixels.mjs repeat)
echo "407ec3be6813ea054e34715e5e410017fe2650b69d058cc17b3d6f1513721e66  $SCRATCH/.cache/effect-ui/baseline.json" | sha256sum -c -
node tools/effect-ui/seal.mjs "$SCRATCH/.cache/effect-ui/before" "$SCRATCH/.cache/effect-ui/baseline.json"
test ! -e .cache/effect-ui/before && test ! -e .cache/effect-ui/baseline.json || exit 1
cp -R "$SCRATCH/.cache/effect-ui/before" .cache/effect-ui/
cp "$SCRATCH/.cache/effect-ui/baseline.json" .cache/effect-ui/
```

The scratch copy has no `.env.local`, and the fixture build needs none. `git init` gives it its own repository boundary: inside the checkout, whose `.gitignore` covers `.cache`, Tailwind would scan a different set of sources and emit a different stylesheet. With it, the rebuilt `react-fixture-dist` is byte-identical to the one built in the checkout.
