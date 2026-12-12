/**
 * Test-only build of the Effect UI app for the migration's screenshot and flow
 * checks. It reuses `apps/frontend/vite.config.ts` unchanged and aliases only
 * the two packages that leave the browser, `@workos-inc/authkit-js` and
 * `@confect/js`, to the fixture adapters in this folder. The entry, the root
 * component, the session service and every view are the app's own.
 *
 * Run from `apps/frontend` (see `tools/effect-ui/README.md`):
 *   pnpm exec vite build   --config ../../tools/effect-ui/effect/vite.config.mts --mode fixture
 *   pnpm exec vite preview --config ../../tools/effect-ui/effect/vite.config.mts --mode fixture
 */
import path from 'node:path';

import * as Predicate from 'effect/Predicate';

import frontendConfig from '../../../apps/frontend/vite.config.ts';

const repoRoot = path.resolve(import.meta.dirname, '../../..');
const frontendRoot = path.join(repoRoot, 'apps/frontend');
const toolsRoot = path.join(repoRoot, 'tools/effect-ui');

/** Loopback only; change with `VISIT_PASS_FIXTURE_PORT`. */
const PORT = Number(process.env.VISIT_PASS_FIXTURE_PORT ?? 4317);

const ADAPTERS: Record<string, string> = {
  '@workos-inc/authkit-js': path.join(toolsRoot, 'effect/authkit-js.ts'),
  '@confect/js': path.join(toolsRoot, 'effect/confect-js.ts'),
};

const APP_SOURCES = [
  path.join(frontendRoot, 'src') + path.sep,
  path.join(repoRoot, 'packages/ui/src') + path.sep,
];

const isBareSpecifier = (source: string) =>
  !source.startsWith('.') &&
  !source.startsWith('/') &&
  !source.startsWith('\0');

/**
 * App modules get the fixture adapters for the two boundary packages. Files
 * under `tools/effect-ui` resolve packages as the app's entry would, so the
 * adapters import the real `@confect/js`, AuthKit and the app's Effect. The
 * build-time render of `/` runs in Node and calls neither boundary, so it
 * keeps the real packages; the adapters need a browser window.
 */
const fixtureBoundaries = {
  name: 'visit-pass-fixture-boundaries',
  enforce: 'pre' as const,
  async resolveId(
    this: {
      environment: { name: string };
      resolve: (
        source: string,
        importer: string,
        options: Record<string, unknown>
      ) => Promise<unknown>;
    },
    source: string,
    importer: string | undefined,
    options: Record<string, unknown>
  ) {
    const isBrowserBuild = this.environment.name === 'client';
    if (!isBrowserBuild) return null;
    if (Predicate.isUndefined(importer)) return null;
    const importerPath = importer.split('?')[0] ?? importer;

    const adapter = ADAPTERS[source];
    const isAppImport = APP_SOURCES.some((dir) => importerPath.startsWith(dir));
    const useAdapter = Predicate.isNotUndefined(adapter) && isAppImport;
    if (useAdapter) return adapter;

    const isToolImport = importerPath.startsWith(toolsRoot + path.sep);
    const resolveFromApp = isToolImport && isBareSpecifier(source);
    if (resolveFromApp)
      return this.resolve(source, path.join(frontendRoot, 'src/entry.ts'), {
        ...options,
        skipSelf: true,
      });

    return null;
  },
};

export default async (env: { command: 'build' | 'serve'; mode: string }) => {
  if (env.mode !== 'fixture')
    throw new Error(
      'The Visit Pass fixture build only runs with --mode fixture.'
    );

  // Public, inert values: the fixture never contacts Convex or WorkOS.
  process.env.VITE_CONVEX_URI = 'https://fixture.invalid';
  process.env.VITE_WORKOS_CLIENT_ID = 'client_fixture';
  process.env.VITE_PR_PREVIEW = 'false';
  delete process.env.VITE_DEV_SERVER_PORT;

  const base = await frontendConfig({ ...env, isSsrBuild: false });

  return {
    ...base,
    // No env files: the bundle sees only the inert values above.
    envDir: path.join(toolsRoot, 'effect'),
    plugins: [fixtureBoundaries, ...(base.plugins ?? [])],
    build: {
      outDir: path.join(repoRoot, '.cache/effect-ui/effect-fixture-dist'),
      emptyOutDir: true,
    },
    preview: { host: '127.0.0.1', port: PORT, strictPort: true },
    server: { host: '127.0.0.1', port: PORT, strictPort: true },
    root: frontendRoot,
  };
};
