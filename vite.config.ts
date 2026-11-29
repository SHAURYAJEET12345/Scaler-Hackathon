import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/**
 * Client build config: emits the production bundle into `dist/client`, which the
 * Express server serves at http://localhost:3000.
 */
export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist/client',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:3000',
      '/health': 'http://localhost:3000',
    },
  },
});
