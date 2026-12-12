import path from 'node:path';

import tailwindcss from '@tailwindcss/vite';
import { type DotenvPopulateInput, expand } from 'dotenv-expand';
import * as Predicate from 'effect/Predicate';
import { defineConfig, loadEnv } from 'vite';

const rootMonorepoDir = path.resolve(import.meta.dirname, '../..');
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

export default defineConfig(({ mode }) => {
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
    plugins: [tailwindcss()],
  };
});
