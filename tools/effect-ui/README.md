# Visit Pass migration checks

Run the Claude Workflow in [visit-pass-effect-ui.js](../../.claude/workflows/visit-pass-effect-ui.js) in the provisioned linked checkout on `feat/effect-ui-migration`. The original application is the tree at `2d6eda4f11468297fb8dd5004763d6c7e5a526c5`. The workflow creates the application-specific `scenarios.mjs` driver in its first phase and records the isolated fixture build and startup commands in `.cache/effect-ui/contract.md`. It must establish reproducibility before touching the application.

## Capture contract

Use Node 24.22.2, pnpm 12.5.1, the locked Playwright Chromium build and the same host fonts throughout. Install the browser with `pnpm exec playwright install chromium` if needed. The test-only service adapters must never become a production auth bypass. The driver exports `openScene(page, origin, scene)` and must exercise the rendered app with deterministic demo data, confirm the expected state and wait for any transitions. All cases come from [matrix.mjs](./matrix.mjs). Every case uses an isolated browser context with fixed time, locale, timezone and theme. Viewports are 1440 × 1000 and 390 × 844 CSS pixels.

From the repo root with the original fixture server running at the loopback origin in `ORIGIN`, run these commands in order. Stop at the first failure.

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
