/**
 * Test-only build of the original React app for the Effect UI migration's
 * screenshot baseline. It reuses `apps/frontend/vite.config.ts` unchanged and
 * aliases only the boundaries that leave the browser, AuthKit and Confect, to
 * the fixture adapters in this folder. Every view, style and hook is the app's.
 *
 * Run from `apps/frontend` (see `tools/effect-ui/README.md`):
 *   pnpm exec vite build   --config ../../tools/effect-ui/react/vite.config.mts --mode fixture
 *   pnpm exec vite preview --config ../../tools/effect-ui/react/vite.config.mts --mode fixture
 */
import path from 'node:path';

import frontendConfig from '../../../apps/frontend/vite.config.ts';

const repoRoot = path.resolve(import.meta.dirname, '../../..');
const frontendRoot = path.join(repoRoot, 'apps/frontend');
const toolsRoot = path.join(repoRoot, 'tools/effect-ui');

/** Loopback only; change with `VISIT_PASS_FIXTURE_PORT`. */
const PORT = Number(process.env.VISIT_PASS_FIXTURE_PORT ?? 4317);

const ADAPTERS: Record<string, string> = {
  '@workos-inc/authkit-react': path.join(toolsRoot, 'react/authkit-react.ts'),
  'convex/react': path.join(toolsRoot, 'react/convex-react.ts'),
  '@confect/react': path.join(toolsRoot, 'react/confect-react.ts'),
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
 * App modules get the fixture adapters for the three boundary packages. Files
 * under `tools/effect-ui` resolve packages as the app's entry would, so the
 * adapters import the real `@confect/react`, the app's React and its Effect.
 */
const fixtureBoundaries = {
  name: 'visit-pass-fixture-boundaries',
  enforce: 'pre' as const,
  async resolveId(
    this: {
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
    if (importer === undefined) return null;
    const importerPath = importer.split('?')[0] ?? importer;

    const adapter = ADAPTERS[source];
    const isAppImport = APP_SOURCES.some((dir) => importerPath.startsWith(dir));
    if (adapter !== undefined && isAppImport) return adapter;

    const isToolImport = importerPath.startsWith(toolsRoot + path.sep);
    if (isToolImport && isBareSpecifier(source))
      return this.resolve(source, path.join(frontendRoot, 'src/main.tsx'), {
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
    envDir: path.join(toolsRoot, 'react'),
    plugins: [fixtureBoundaries, ...(base.plugins ?? [])],
    build: {
      outDir: path.join(repoRoot, '.cache/effect-ui/react-fixture-dist'),
      emptyOutDir: true,
    },
    preview: { host: '127.0.0.1', port: PORT, strictPort: true },
    server: { host: '127.0.0.1', port: PORT, strictPort: true },
    root: frontendRoot,
  };
};
