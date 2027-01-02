// Used inside the sandbox container. Only node: imports, because the config dir has no node_modules of its own.
import { appendFileSync } from 'node:fs';

const withChecks = process.env.QB_MODE === 'check';
let logged = 0;

export default {
  cacheDir: '/tmp/.vite',
  test: {
    include: withChecks ? ['tests/**/*.test.ts', 'checks/**/*.test.ts'] : ['tests/**/*.test.ts'],
    testTimeout: Number(process.env.QB_TEST_TIMEOUT ?? 10_000),
    hookTimeout: 10_000,
    pool: 'threads',
    maxWorkers: 1,
    fileParallelism: false,
    watch: false,
    reporters: [
      ['json', { outputFile: '/work/result.json' }],
      // Capture the user's console output for the "Output" tab (capped at 20 KB).
      {
        onUserConsoleLog(log) {
          if (logged >= 20_000) return;
          const line = (log.type === 'stderr' ? '[err] ' : '') + log.content;
          logged += line.length;
          appendFileSync('/work/console.log', line);
        },
      },
    ],
  },
};
