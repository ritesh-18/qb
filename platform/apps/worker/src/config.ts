import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

function int(name: string, fallback: number): number {
  const v = process.env[name];
  const n = v ? Number(v) : NaN;
  return Number.isFinite(n) ? n : fallback;
}

/** Docker Desktop on macOS exposes the socket under ~/.docker/run; Linux uses /var/run. */
function dockerSocket(): string | undefined {
  if (process.env.DOCKER_HOST) return undefined; // dockerode reads DOCKER_HOST itself
  const candidates = ['/var/run/docker.sock', join(homedir(), '.docker/run/docker.sock')];
  return candidates.find((p) => existsSync(p));
}

export const config = {
  redisUrl: process.env.REDIS_URL ?? 'redis://localhost:6390',
  image: process.env.SANDBOX_IMAGE ?? 'qbank-sandbox:local',
  /** "runsc" (gVisor) in production. Empty = Docker's default runtime (runc), used locally on macOS. */
  runtime: process.env.SANDBOX_RUNTIME || undefined,
  concurrency: int('WORKER_CONCURRENCY', 3),
  timeoutMs: int('RUN_TIMEOUT_MS', 20_000),
  memoryMb: int('SANDBOX_MEMORY_MB', 512),
  cpus: int('SANDBOX_CPUS', 1),
  pids: int('SANDBOX_PIDS', 128),
  dockerSocket: dockerSocket(),
  contentDir: process.env.CONTENT_DIR ?? join(process.cwd(), '../../..'),
};
