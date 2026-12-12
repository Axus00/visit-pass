import { defineConfig } from 'vitest/config';

export default defineConfig({
  envDir: '../../',
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'jsdom',
    // `env.ts` decodes at module scope; tests never connect to these.
    env: {
      VITE_CONVEX_URI: 'https://test.convex.cloud',
      VITE_WORKOS_CLIENT_ID: 'client_test',
    },
  },
});
