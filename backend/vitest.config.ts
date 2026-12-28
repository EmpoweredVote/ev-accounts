import { defineConfig } from 'vitest/config';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    environment: 'node',
    // No test reads the real session folders, or our storage, through scripts/legiscan/sessions.py.
    env: { BILL_SESSIONS_ROOT: '/nonexistent-bill-sessions', LEGISCAN_ENV_FILE: '/nonexistent-env' },
    globals: true,
    include: [
      '../tests/**/*.{test,spec}.{ts,js}',
      'src/**/*.{test,spec}.{ts,js}',
      'test/**/*.{test,spec}.{ts,js}',
      'scripts/**/*.{test,spec}.{ts,js}',
    ],
    testTimeout: 30000,
    hookTimeout: 30000,
    pool: 'forks',
  },
  resolve: {
    alias: {
      '@backend': path.resolve(__dirname, './src'),
      'supertest': path.resolve(__dirname, 'node_modules/supertest'),
    },
  },
});
