import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/**
 * Test runner config: jsdom for component tests, node-compatible globals for
 * the parser and server suites.
 */
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: false,
    include: ['tests/**/*.test.{ts,tsx}'],
    restoreMocks: true,
  },
});
