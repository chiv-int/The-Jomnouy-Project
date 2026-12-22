import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`. Requires Vite 8, which ships this option.
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.spec.ts'],
    coverage: {
      thresholds: {
        'src/*/*.service.ts': {
          lines: 90,
        },
      },
      exclude: ['src/prisma/prisma.service.ts'],
    },
  },
});
