import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['engines/__tests__/**/*.test.ts'],
  },
});
