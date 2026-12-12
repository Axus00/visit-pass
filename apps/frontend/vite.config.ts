import path from 'node:path';

import tailwindcss from '@tailwindcss/vite';
import { type DotenvPopulateInput, expand } from 'dotenv-expand';
import * as Predicate from 'effect/Predicate';
import { plugin as htmlServer } from 'effect/ui/html/HtmlServerVite';
import { type Plugin, defineConfig, loadEnv } from 'vite';

const rootMonorepoDir = path.resolve(import.meta.dirname, '../..');
const APP_SHELL = 'app-shell.html';
const DEFAULT_VITE_DEV_SERVER_PORT = 5173;

const definedProcessEnv = () =>
  Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] => entry[1] !== undefined
    )
  );

/** Expands `${VAR}` references in `VITE_*` process variables, as the React app did. */
function expandProcessEnv(prefix = 'VITE_') {
  const parsed = Object.fromEntries(
    Object.entries(definedProcessEnv()).filter(([key]) =>
      key.startsWith(prefix)
    )
  );
  const processEnv: DotenvPopulateInput = definedProcessEnv();

  expand({ parsed, processEnv });

  for (const [key, value] of Object.entries(parsed)) {
    process.env[key] = value;
  }

  return parsed;
}

/**
 * `vite preview` answers every URL that is not a file with the app shell, as
 * `vercel.json` does. It runs after Vite's own page fallback, which has
 * already pointed `/` at the prerendered `index.html`.
 */
const appShellFallback: Plugin = {
  name: 'visit-pass-app-shell-fallback',
  configurePreviewServer: (server) => () => {
    server.middlewares.use((request, _response, next) => {
      const isRead = request.method === 'GET' || request.method === 'HEAD';
      const isUnmatchedPage =
        isRead && !(request.url ?? '/').split('?')[0]!.endsWith('.html');
      if (isUnmatchedPage) request.url = `/${APP_SHELL}`;
      next();
    });
  },
};

export default defineConfig(({ command, mode, isPreview }) => {
  const runtimeEnv = {
    ...loadEnv(mode, rootMonorepoDir, ''),
    ...expandProcessEnv(),
  };
  const configuredPort = Number(runtimeEnv.VITE_DEV_SERVER_PORT);
  // WorkOS only redirects to the port `pnpm setup:worktree` registered.
  const port =
    Number.isInteger(configuredPort) && configuredPort > 0
      ? configuredPort
      : DEFAULT_VITE_DEV_SERVER_PORT;
  // The worktree's Convex deployment, whose HTTP actions serve AuthKit's API.
  const convexSiteUrl = runtimeEnv.CONVEX_SITE_URL;
  const hasConvexSite =
    Predicate.isNotUndefined(convexSiteUrl) && convexSiteUrl !== '';

  // The dev server stays a client-only SPA; builds prerender `/` and
  // `vite preview` serves pages as files (`appType: 'mpa'`).
  const servesPrerenderedPages = command === 'build' || isPreview === true;

  return {
    // The worktree's `.env.local` sits at the repo root, beside the backend's.
    envDir: rootMonorepoDir,
    server: { port, strictPort: true },
    // `vite preview` serves a production build, which calls AuthKit's API on
    // its own host: this is `vercel.json`'s rewrite to the backend (ADR 0012).
    preview: {
      port,
      strictPort: true,
      proxy: hasConvexSite
        ? {
            '/user_management/': { target: convexSiteUrl, changeOrigin: true },
          }
        : {},
    },
    // Two pages: `index.html`, which the build prerenders `/` into, and the
    // app shell for every other URL (ADR 0013).
    environments: {
      client: {
        build: {
          rolldownOptions: {
            input: [
              path.resolve(import.meta.dirname, 'index.html'),
              path.resolve(import.meta.dirname, APP_SHELL),
            ],
          },
        },
      },
    },
    plugins: [
      tailwindcss(),
      ...(servesPrerenderedPages
        ? [htmlServer({ entry: '/src/entry.server.ts' }), appShellFallback]
        : []),
    ],
  };
});
