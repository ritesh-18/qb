import { Worker, type Job } from 'bullmq';
import { Redis } from 'ioredis';
import { hostname } from 'node:os';
import { RUN_QUEUE, type RunJobData, type SubmissionResult } from '@qbank/shared';
import { config } from './config.js';
import { cleanupStale, ensureImage, runInSandbox } from './sandbox.js';

// The worker has no database access. It takes jobs from Redis, runs them in a sandbox,
// and returns the result as the job's return value. The API stores it.
const connection = new Redis(config.redisUrl, { maxRetriesPerRequest: null });

async function handle(job: Job<RunJobData>): Promise<SubmissionResult> {
  await job.updateProgress({ state: 'running' });
  const { questionId, mode, files, tests, checks, level, bridge } = job.data;
  const language = job.data.language ?? 'ts'; // jobs queued before the language field existed
  const result = await runInSandbox({ questionId, mode, language, files, tests, checks, level: level ?? null, bridge: bridge ?? null });
  console.log(`[run] ${job.id} ${questionId} ${mode} ${language}${level ? ` ${level}` : ''} -> ${result.status} ${result.passed}/${result.total} in ${result.durationMs} ms`);
  return result;
}

async function main() {
  await ensureImage();
  const removed = await cleanupStale(0);
  if (removed) console.log(`[cleanup] removed ${removed} leftover sandbox containers`);

  const worker = new Worker<RunJobData, SubmissionResult>(RUN_QUEUE, handle, {
    connection,
    concurrency: config.concurrency,
    name: `worker@${hostname()}`,
    lockDuration: config.timeoutMs * 3 + 30_000,
    removeOnComplete: { age: 3600, count: 1000 },
    removeOnFail: { age: 24 * 3600 },
  });
  worker.on('failed', (job, err) => console.error(`[run] ${job?.id} failed: ${err.message}`));
  worker.on('error', (err) => console.error('[worker] error', err.message));

  const sweep = setInterval(() => cleanupStale().catch((e) => console.error('[cleanup]', e.message)), 60_000);
  console.log(
    `[worker] ready: queue=${RUN_QUEUE} concurrency=${config.concurrency} image=${config.image} runtime=${config.runtime ?? 'default'} timeout=${config.timeoutMs}ms`,
  );

  const shutdown = async (sig: string) => {
    console.log(`[worker] ${sig}: finishing active runs...`);
    clearInterval(sweep);
    await worker.close();
    await connection.quit();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

main().catch((e) => {
  console.error('[worker] fatal:', e.message);
  process.exit(1);
});
