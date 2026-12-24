import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify('test') },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: { include: ['src/tests/**/*.test.ts'], environment: 'node', // The contrast test reads the real design tokens.
    css: { include: [/tokens\.css/] },
    setupFiles: ['src/tests/setup.ts'] },
});
