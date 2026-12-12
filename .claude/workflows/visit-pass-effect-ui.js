export const meta = {
  name: 'visit-pass-effect-ui',
  description: 'Migrate Visit Pass from React to Effect UI and prove desktop and mobile pixel parity.',
  phases: [
    {title:'Baseline', detail:'Seal 116 reproducible React screenshots and the interaction contract'},
    {title:'Foundation', detail:'Resolve the Effect and Confect versions, prove auth, routing and a live typed query'},
    {title:'Port', detail:'Build the shell, membership flows and apartments in parallel'},
    {title:'Integrate', detail:'Cut over the production app, UI package, tests, scripts and conventions'},
    {title:'Verify', detail:'Compare decoded pixels, run live flows and independently audit behavior'},
    {title:'Finish', detail:'Fix discrepancies, recapture, and verify the exact commit'},
  ],
}

const base = '2d6eda4f11468297fb8dd5004763d6c7e5a526c5'
const scope = `
In the current linked visit-pass checkout on feat/effect-ui-migration, migrate the entire existing web frontend to React-free effect/ui and effect/ui/html with the same Spanish UI and behavior as ${base}. Verify pwd, git status, branch, ancestry, AGENTS.md, docs/agents/{linked-git-worktree,frontend-standards}.md before working. Never edit the main checkout or references. Use pnpm. This worktree is already provisioned. Use only its local isolated test environment and demo identities. Never print secrets or capture credentials, export auth state or commit logs, images or .env files. Keep artifacts in .cache/effect-ui. Never push, merge, deploy to shared environments, message others, or start agents. Keep unrelated user work intact. Commit only when explicitly assigned, using conventional messages. Do not modify unrelated features, schema, product policy or permissions.
User approved replacing incompatible React-specific AGENTS.md and frontend conventions, including router, TanStack Form and Sonner. Preserve validation, URLs, notifications, accessibility, mobile Sheets, mobile safe areas, and typed backend projections. Keep all non-conflicting conventions. Read Effect LLMS.md per AGENTS before Effect code, verify installed release source and ai-docs for library behavior. Before backend work read docs/agents/backend-standards.md and packages/backend/src/convex/_generated/ai/guidelines.md. Prefer exact installed files when opensrc is unavailable or mismatched.
Read the real code at the base with git show. Read-only precedents on this machine: git -C ~/code/tap-counter show ed3ac03f:packages/shared-counter-client/src/SharedCounter.ts and apps/web-effect-ui/src/{App,SharedCounter,routes,entry}.ts for Query.StreamService, typed Confect WebSocketClient, Command, UiSchema, routing, scene/play tests. Use git -C ~/.t3/projects/prompt-scratchpad-vanilla show 91e3bca:apps/web/src/App.ts and neighboring files for client rendering, scoped browser services and subscriptions. This is a Vite SPA. Don't introduce native, SSR, BlockNote, or replace WorkOS with a different identity provider.
For all verification use actual test results. Require desktop and emulated mobile browser checks. Record physical-device coverage separately as evidence or a limitation. Fail on unexpected console errors. In intentional duplicate tests, verify the exact typed rejection and visible toast during that step. Stop only servers you started. No weakening tests, mocks in production, screenshot rendering, old app fallback, baseline edits, masks, or exceptions for antialiasing. Save short, sanitized evidence in .cache/effect-ui for the next step. Report incomplete work accurately.`

const result = {
  type: 'object',
  properties: {
    ok: {type:'boolean'},
    summary: {type:'string'},
    evidence: {type:'array',items:{type:'string'}},
    problems: {type:'array',items:{type:'string'}},
  },
  required: ['ok','summary','evidence','problems'],
}

const run = (label, step, instructions) => agent(`${scope}
${instructions}
Return ok only if your assigned work is complete. Supply changed paths, check results and evidence paths. List remaining problems with the failing command or file and line.`, {label,phase:step,schema:result,effort:'high'})

const clean = r => Boolean(r && r.ok && r.problems.length === 0)
// Retry incomplete work twice. Missing agent results always stop the phase.
const settle = async (label, step, first, owners, focus) => {
  let r = first
  for (let pass = 1; pass <= 2 && r && !clean(r); pass++) {
    log(`${label}: ${r.problems.length} open items, closure pass ${pass}`)
    const closed = await run(`${label}-close-${pass}`, step, `
Close out the ${step} phase. Its latest result: ${JSON.stringify(r)}.
Read .cache/effect-ui/{contract,design}.md. Work through every listed problem. Resolve each one that belongs to the ${step} assignment now and prove the fix with actual test results. ${focus}
Only work that this workflow explicitly assigns to a later step (${owners}) may be handed off. A handoff is not resolved by being dropped: record it in .cache/effect-ui/design.md under "Handoffs" with its owner and acceptance check, and list it in evidence, not problems. Anything belonging to ${step} that stays unresolved stays in problems. Never edit the sealed baseline. Commit fixes conventionally and leave a clean tree.`)
    if (!closed) return r
    r = {...closed, summary: `${r.summary}\n\nClosure pass ${pass}: ${closed.summary}`, evidence: [...r.evidence, ...closed.evidence]}
  }
  return r
}
phase('Baseline')
const baseline = await run('freeze-react','Baseline',`
Do this BEFORE any dependency or app changes. Check git diff ${base} -- apps/frontend packages/ui shows the original app. Inventory routes and all existing UI and frontend tests. Write the interaction checklist and command recipes to .cache/effect-ui/contract.md.
Implement the repeatable browser fixture driver under tools/effect-ui. Supply scenarios.mjs exporting openScene(page,origin,scene) for every case in matrix.mjs. Use the actual app and components in a test-only Vite build with deterministic demo responses injected at auth/Confect boundaries, based on the test harness. Mock no views. Same typed fixture data and actions for both renderers, no network or real clock. Pin timestamps and images; avoid external redirects and mask nothing. Never ship fixture paths or allow production to enable them. Assert the expected visible Spanish content, role and state per scene with stable accessible locators. Wait for terminal layout including dialogs, transitions, focus and fonts. Keep error and loading states distinct. Avoid development tooling in captures. Test actual inputs, confirmation actions, pending states and keyboard flows in addition to screenshots. Add repeatable commands, including how to rebuild baseline from git archive in ignored scratch space after migration. Keep scenarios, fixtures, and assertions independent of the implementation. Test-only React adapter must stay outside the final app and be recoverable via git.
Use Playwright in repo tests. Serve fixture builds only on loopback. Run node tools/effect-ui/capture.mjs before <origin>, then repeat with repeat replacing before, then node tools/effect-ui/pixels.mjs repeat. Fix fixture nondeterminism before proceeding. Require 116/116 exact repeat, verify representative screenshot contents manually, record baseline.json SHA256 and the fixture commit. Commit only tests, fixture code and instructions. Leave the original app unchanged. Do not proceed without a valid seal.`)
if (!clean(baseline)) return {stoppedAfter:'Baseline',baseline}

phase('Foundation')
const foundationFirst = await run('client-foundation','Foundation',`
Read .cache/effect-ui/contract.md and baseline evidence: ${JSON.stringify(baseline)}.
The repo's Effect 4.0.0-rc.117 lacks effect/ui. Inspect the references' 4.2.1 / Confect 11.1.0 / convex 1.51.1 catalog and verify compatible published peers before aligning a single Effect runtime across consumers. Use the smallest compatible changes, avoiding backend behavior or schema changes. No --force or ignored peers. Check generated refs, codegen, backend tests, setup and preview assumptions. Preserve original React code in git for reference.
Implement and prove a working Vite entry rendering a real Effect UI Html component and scoped services for WorkOS authkit-js, token refresh, org changes, typed Confect live query and mutation/action outcomes. Test an authenticated query with actual worktree accounts, clean disposal and user/org invalidation. Define route, model/message, form, data, component and style contracts in .cache/effect-ui/design.md. Provide shared Effect UI primitives in packages/ui including the current Tailwind tokens, fonts, icon paths, keyboard/focus behavior, menu, tabs, form inputs, disabled/pending, dialog/sheet and toast behavior. Ensure no React in new code. Allow temporary old dependencies only until cutover. Pick public exports and exact paths the three builders can independently use. Commit foundation changes. Verify the working prototype, backend and executable smoke path before returning.`)
const foundation = await settle('client-foundation','Foundation',foundationFirst,
  'Port owns the screens. Integrate owns production cutover, docs and configuration.',
  'Exercise query recovery and WorkOS reconciliation with the isolated demo accounts. Check the sealed reference can be reproduced from the fixture commit.')
if (!clean(foundation)) return {stoppedAfter:'Foundation',baseline,foundation}

phase('Port')
const build = `Read .cache/effect-ui/{design,contract}.md. Follow the authored boundary exactly. Foundation: ${JSON.stringify(foundation)}. Use effect/ui Html components with explicit model/message/update/view, typed commands for writes and scoped subscriptions for reads. No React wrappers, imperative duplicate renderer or component forks for screenshots. Preserve real CSS tokens, breakpoints, geometry, text, focus, validation, live updates, typed errors and accessibility. Port observable tests and run scoped checks. Only edit your assigned files. No commits, installs, global fixes, servers or shared generated files in parallel. Record any boundary issues for integration.`
const ports = await parallel([
  () => run('shell-access','Port',`${build}
Own apps/frontend/src/effect/shell/**. Implement app routing, safe return-to, signed-out landing, /signin, /signup, /callback, /signout, /signout-callback, /sandbox/default-error and fallback, protected /app and /app/perfil. Match loading/errors, auth guards, pending invites via membership module, unit chooser and switcher, role gating and badges, account/profile and persistent system/light/dark mode. Preserve single-entry/retry control, reconciliation before WorkOS switching, active org from token and session cleanup. Implement admin dashboard real counts and actions, navigation sidebar/mobile, resident and gatekeeper views.`),
  () => run('memberships','Port',`${build}
Own apps/frontend/src/effect/memberships/**. Implement memberships list and filters, pending invitations, explicit accept and No soy yo, expiry changing with time, delivery and skipped-email copy link, resend, withdrawal/revoke with confirmation and duplicate-submit guard, preserved names and own-role restrictions. Implement the full invitation form, conditional role/apartment/occupancy fields and validation, toasts and mobile overlays. Provide dashboard actions and pending content to shell.`),
  () => run('apartments','Port',`${build}
Own apps/frontend/src/effect/apartments/**. Implement grouped and ungrouped listings, counts, prefilled creation, rename, removal/deactivation with confirmations, deactivated history and grouping-word settings. Match all form validation and errors, overlays and pending handling. Supply dashboard actions to shell.`),
])
if (ports.length !== 3 || ports.some(p=>!p)) return {stoppedAfter:'Port',ports}

phase('Integrate')
const integrationFirst = await run('cutover','Integrate',`
Read .cache/effect-ui/{contract,design}.md and reconcile all three builders including incomplete tasks: ${JSON.stringify(ports)}.
Wire the actual production entry, effect/ui/html renderer and router, services, screens, CSS, icons, focus and keyboard, error recovery, tests and test-only adapters. Ensure safe navigation, /app direct loads, back/forward, refresh, preview callback/signout, mobile and dark mode. Remove React, React DOM, TSX, React-only libs/providers/plugins/devtools, obsolete generated router and old app/component code from frontend and shared UI. Keep existing test coverage by porting behavior. Update Vite, TS, package exports, scripts, pnpm catalog and lock, setup docs, AGENTS.md, frontend standards and relevant agent context to the approved React-free equivalents. Verify absence from the production bundle, not just source imports. Preserve typed public Confect contracts. Check build, pnpm feedback and pnpm test:run:all; fix breakage. Connect the new test build to the same scenarios and immutable fixtures. Run initial after capture and compare; record pixel mismatches for the repair phase. Commit migration changes locally. Return ok if the new app, builds and tests work and comparisons can run, even if there are visual differences. Record those separately in evidence.`)
const integration = await settle('cutover','Integrate',integrationFirst,
  'Finish owns recorded visual mismatches only.',
  'Require a working production build, passing tests, React-free audit and a successful capture with recorded pixel counts.')
if (!clean(integration)) return {stoppedAfter:'Integrate',integration,ports}

phase('Verify')
const audit = `Read .cache/effect-ui/{design,contract}.md, review git diff ${base}...HEAD. Read only for tracked files. Supply reproducible findings in problems. Do not commit.`
const checks = `Verify baseline seal against the original evidence ${JSON.stringify(baseline)}. Run node --test tools/effect-ui/pixels.test.mjs. Use the documented clean candidate fixture build and pinned browser. Fresh node tools/effect-ui/capture.mjs after <origin> must succeed before node tools/effect-ui/pixels.mjs after. Inspect .cache/effect-ui/after-report/results.json and contact sheets. Require all 116 cases present with zero changed RGBA pixels and matching dimensions. Include exact mismatches and paths. Never update the baseline or lower coverage.`
const reviews = await parallel([
  () => run('pixel-audit','Verify',`${audit} ${checks} Review screenshot fidelity, layouts, sheet safe areas, navigation, dark mode, fonts and focus. Use a separate fixture port from the real app.`),
  () => run('behavior-audit','Verify',`${audit} Independently check the test inventory, data subscriptions, absence of React and org isolation. Exercise the real app with pnpm dev:agent and worktree-only seeded demo identities, using browser tests. Verify auth, refresh, invitations/accept/reject, switch, roles and updates, apartment CRUD, validation, appearance persistence, keyboard and signout. No real email. Compare outcomes with contract. No screenshots of auth credentials. Report untested flows explicitly.`),
])
if (reviews.length!==2 || reviews.some(r=>!r)) return {stoppedAfter:'Verify',reviews}
phase('Finish')
const gate = {
  type:'object',
  properties:{...result.properties,matched:{type:'integer'},changedPixels:{type:'integer'},realFlowsPassed:{type:'boolean'},checksPassed:{type:'boolean'},reactFree:{type:'boolean'},commit:{type:'string'}},
  required:[...result.required,'matched','changedPixels','realFlowsPassed','checksPassed','reactFree','commit'],
}
let pending = reviews
for (let pass=1;pass<=3;pass++) {
  const proof = await agent(`${scope}
Repair pass ${pass}. Read .cache/effect-ui/{design,contract}.md. Resolve findings and any unverified items: ${JSON.stringify(pending)}. Fix actual production code, rerun affected tests, inspect before/after/diff images and iterate to zero differences. Never fake success. ${checks}
Verify pnpm install --frozen-lockfile, pnpm feedback plus separate pnpm lint and pnpm format:check:all, pnpm test:run:all, pnpm --filter @repo/frontend build, React-free dependency and bundle audit and real authenticated browser flows. Recheck fixes. Commit reviewed changes conventionally, no push. Leave clean tree. Save reproducible commands, counts, actual screenshot gallery and diff paths, commit, limitations and test evidence in .cache/effect-ui/final.md. Report ok only if every gate is met on that exact version. Use -1 for an unknown count.`, {label:'repair-and-prove-'+pass,phase:'Finish',schema:gate,effort:'high'})
  if (!proof) return {stoppedAfter:'Finish',pending}
  if (clean(proof) && proof.matched===116 && proof.changedPixels===0 && proof.realFlowsPassed && proof.checksPassed && proof.reactFree && proof.commit) return {status:'verified',baseline,foundation,ports,integration,reviews,proof}
  pending = [proof]
}
return {status:'incomplete',pending,reviews}
