import Docker from 'dockerode';
import { PassThrough } from 'node:stream';
import type { BridgeConfig, FileMap, Language, RunMode, SubmissionResult } from '@qbank/shared';
import { config } from './config.js';

const MARK = '@@QB_RESULT@@';
const MAX_OUTPUT = 2_000_000;
export const SANDBOX_LABEL = 'qbank.sandbox';

export const docker = new Docker(config.dockerSocket ? { socketPath: config.dockerSocket } : undefined);

export interface SandboxInput {
  questionId: string;
  mode: RunMode;
  language?: Language; // default 'ts'
  files: FileMap;
  tests?: FileMap; // the question's tests (the API sends them with every run)
  checks?: FileMap; // hidden checks, check mode only
  level?: string | null; // run only "L1 · …" (etc.) tests
  bridge?: BridgeConfig | null; // the question's bridge.json, for non-TS languages
}

function failure(status: 'error' | 'timeout', message: string, durationMs: number, stdout = ''): SubmissionResult {
  return { status, passed: 0, failed: 0, total: 0, levels: [], tests: [], durationMs, error: message, stdout };
}

/**
 * Runs one submission in a fresh, locked-down container:
 * no network, read-only root filesystem, small tmpfs, memory/CPU/PID limits,
 * no Linux capabilities, non-root user, hard wall-clock timeout. Always removed afterwards.
 */
export async function runInSandbox(input: SandboxInput, signal?: AbortSignal): Promise<SubmissionResult> {
  const started = Date.now();
  // Python / Java / C++ run through the language bridge (compile step + a second process): more time and memory.
  const lang = input.language ?? 'ts';
  const bridged = lang === 'python' || lang === 'java' || lang === 'cpp';
  const timeoutMs = bridged ? config.timeoutMs * 6 : config.timeoutMs;
  const memoryMb = lang === 'java' ? Math.max(config.memoryMb, 1280) : bridged ? Math.max(config.memoryMb, 1024) : config.memoryMb;
  const mem = memoryMb * 1024 * 1024;
  const container = await docker.createContainer({
    Image: config.image,
    // Payload as base64 argv chunks (<= 100 KB each; Linux caps one argument at 128 KB).
    Cmd: chunk(Buffer.from(JSON.stringify(input)).toString('base64'), 100_000),
    AttachStdin: false,
    AttachStdout: true,
    AttachStderr: true,
    Tty: false,
    NetworkDisabled: true,
    Labels: { [SANDBOX_LABEL]: 'true', 'qbank.question': input.questionId },
    HostConfig: {
      NetworkMode: 'none',
      Memory: mem,
      MemorySwap: mem,
      NanoCpus: Math.round(config.cpus * 1e9),
      PidsLimit: config.pids,
      ReadonlyRootfs: true,
      // /work allows exec: compiled C++ submissions run from there (inside gVisor). /tmp stays noexec.
      Tmpfs: { '/work': 'rw,exec,size=96m,mode=1777', '/tmp': 'rw,size=64m,mode=1777' },
      CapDrop: ['ALL'],
      SecurityOpt: ['no-new-privileges'],
      Ulimits: [{ Name: 'nofile', Soft: 512, Hard: 512 }],
      ...(config.runtime ? { Runtime: config.runtime } : {}),
    },
  });

  let output = '';
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    container.kill().catch(() => {});
  }, timeoutMs);
  const onAbort = () => container.kill().catch(() => {});
  signal?.addEventListener('abort', onAbort);

  try {
    const stream = (await container.attach({ stream: true, stdout: true, stderr: true })) as NodeJS.ReadableStream;
    const out = new PassThrough();
    out.on('data', (d: Buffer) => {
      if (output.length < MAX_OUTPUT) output += d.toString('utf8');
    });
    docker.modem.demuxStream(stream, out, out);
    const ended = new Promise<void>((resolve) => {
      stream.on('end', resolve);
      stream.on('close', resolve);
      stream.on('error', () => resolve());
    });

    await container.start();

    const exit = (await container.wait()) as { StatusCode: number };
    await Promise.race([ended, new Promise((r) => setTimeout(r, 500))]);
    const durationMs = Date.now() - started;

    if (timedOut) {
      return failure('timeout', `Time limit exceeded (${Math.round(timeoutMs / 1000)} s). Look for an infinite loop or a promise that never settles.`, durationMs, tail(output));
    }
    const info = await container.inspect().catch(() => null);
    if (info?.State?.OOMKilled) {
      return failure('error', `Memory limit exceeded (${config.memoryMb} MB).`, durationMs, tail(output));
    }
    const idx = output.lastIndexOf(MARK);
    if (idx === -1) {
      return failure('error', `The sandbox exited (code ${exit.StatusCode}) without a result.`, durationMs, tail(output));
    }
    const line = output.slice(idx + MARK.length).split('\n')[0] ?? '';
    const result = JSON.parse(line) as SubmissionResult;
    return { ...result, durationMs: result.durationMs || durationMs };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
    await container.remove({ force: true }).catch(() => {});
  }
}

function chunk(s: string, size: number): string[] {
  const out: string[] = [];
  for (let i = 0; i < s.length; i += size) out.push(s.slice(i, i + size));
  return out.length ? out : [''];
}

function tail(s: string): string {
  return s.replace(/\u001b\[[0-9;]*m/g, '').slice(-4000);
}

/** Removes sandbox containers left behind by a crash (older than the timeout + margin). */
export async function cleanupStale(maxAgeMs = config.timeoutMs * 6 + 60_000): Promise<number> {
  const list = await docker.listContainers({ all: true, filters: { label: [`${SANDBOX_LABEL}=true`] } });
  const now = Date.now() / 1000;
  let removed = 0;
  for (const c of list) {
    if (now - c.Created > maxAgeMs / 1000) {
      await docker.getContainer(c.Id).remove({ force: true }).catch(() => {});
      removed++;
    }
  }
  return removed;
}

export async function ensureImage(): Promise<void> {
  try {
    await docker.getImage(config.image).inspect();
  } catch {
    throw new Error(`Sandbox image "${config.image}" not found. Build it with: npm run sandbox:build (from platform/)`);
  }
}
