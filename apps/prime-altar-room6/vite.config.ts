import { defineConfig } from 'vitest/config';
export default defineConfig({
  base: './',
  test: { include: ['tests/**/*.test.ts'] },
  build: { target: 'es2022', chunkSizeWarningLimit: 650 },
});
