import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // .test.tsx files render React and opt into jsdom with a
    // `// @vitest-environment jsdom` line at the top.
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
