import { defineConfig, type Plugin } from 'vitest/config';

// `npm test` runs every question's tests against YOUR code in src/.
// `npm run test:solution` runs the same tests against the reference code in solution/,
// which proves the tests themselves are correct.
function useReferenceSolution(): Plugin {
  return {
    name: 'use-reference-solution',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!process.env.SOLUTION || !importer || !importer.includes('/tests/')) return null;
      if (!source.startsWith('../src')) return null;
      return this.resolve(source.replace('../src', '../solution'), importer, { ...options, skipSelf: true });
    },
  };
}

export default defineConfig({
  plugins: [useReferenceSolution()],
  test: {
    include: ['**/tests/**/*.test.ts'],
    exclude: ['node_modules/**'],
    testTimeout: 10_000,
  },
});
