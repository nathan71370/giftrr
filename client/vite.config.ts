import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { inkrr } from '@azrodorza/inkrr/vite';

export default defineConfig({
  // Inkrr sets the theme and the language before first paint (inline script in <head>).
  plugins: [react(), inkrr({ app: 'giftrr' })],
  server: {
    port: 5187,
    strictPort: true,
    proxy: { '/api': 'http://localhost:3007' },
  },
  build: { sourcemap: false },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
