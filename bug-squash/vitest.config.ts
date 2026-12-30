import { defineConfig, type Plugin } from 'vitest/config';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// npm test        -> tests/  against the buggy code in src/
// npm run check   -> tests/ + checks/ (checks cover the bugs that have no visible test)
// SOLUTION=1      -> the same files, run against the fixed code in answers/<round>/solution/
const root = dirname(fileURLToPath(import.meta.url));

function useAnswers(): Plugin {
  return {
    name: 'use-answers',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!process.env.SOLUTION || !importer || !source.startsWith('../src')) return null;
      const parts = relative(root, importer).split(sep); // ['01-payments-ledger', 'tests', 'x.test.ts']
      const [round, area] = parts;
      if (!round || (area !== 'tests' && area !== 'checks')) return null;
      const target = join(root, 'answers', round, 'solution', source.slice('../src'.length));
      return this.resolve(target, importer, { ...options, skipSelf: true });
    },
  };
}

export default defineConfig({
  plugins: [useAnswers()],
  test: {
    include: process.env.CHECKS ? ['[0-9]*/tests/**/*.test.ts', '[0-9]*/checks/**/*.test.ts'] : ['[0-9]*/tests/**/*.test.ts'],
    exclude: ['node_modules/**', 'answers/**'],
    testTimeout: 10_000,
  },
});
