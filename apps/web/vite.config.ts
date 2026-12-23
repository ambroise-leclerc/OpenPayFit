import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  server: {
    // En développement, l'API est jointe par la même origine que l'interface (ADR-0005).
    proxy: { '/api': 'http://localhost:3000' },
  },
  test: {
    name: 'web',
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/tests.ts',
    css: { modules: { classNameStrategy: 'non-scoped' } },
  },
});
