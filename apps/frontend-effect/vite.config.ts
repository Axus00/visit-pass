import path from 'node:path';

import tailwindcss from '@tailwindcss/vite';
import { type DotenvPopulateInput, expand } from 'dotenv-expand';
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
  const port = Number(runtimeEnv.VITE_DEV_SERVER_PORT);

  return {
    // The worktree's `.env.local` sits at the repo root, beside the backend's.
    envDir: rootMonorepoDir,
    server: {
      // WorkOS only redirects to the port `pnpm setup:worktree` registered.
      port:
        Number.isInteger(port) && port > 0
          ? port
          : DEFAULT_VITE_DEV_SERVER_PORT,
      strictPort: true,
    },
    plugins: [tailwindcss()],
  };
});
