import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative asset URLs, so the build works under any GitHub Pages project path.
  base: './',
  // three.js alone is larger than the default 500 kB warning threshold.
  build: { chunkSizeWarningLimit: 800 },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
});
