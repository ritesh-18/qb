import { RetriesExhaustedError, runWithRetry } from './retry';
import { Semaphore } from './semaphore';
import { nextSlot, type Clock, type Sleep } from './timing';

export interface JobContext {
  attempt: number;
  /** The grid time this run belongs to, not the time it actually started. */
  scheduledFor: number;
}

export interface JobDefinition<P = unknown> {
  name: string;
  intervalMs: number;
  payload: P;
  handler: (payload: P, context: JobContext) => Promise<void>;
  /** First run time. Defaults to "now" when the job is added. */
  startAt?: number;
  maxRetries?: number;
  retryDelayMs?: number;
  /** Allow a new run to start while the previous one is still going. Default false. */
  allowOverlap?: boolean;
}

export interface RunRecord {
  job: string;
  scheduledFor: number;
  startedAt: number;
  finishedAt: number;
  status: 'succeeded' | 'failed';
  attempts: number;
  error?: string;
}

export interface SchedulerOptions {
  clock: Clock;
  sleep: Sleep;
  /** Maximum number of runs executing at the same time, across all jobs. */
  concurrency: number;
}

interface JobState {
  def: JobDefinition<any>;
  nextRunAt: number;
  /** Runs dispatched and not yet finished, including ones waiting for a slot. */
  running: number;
}

export class Scheduler {
  private readonly jobs = new Map<string, JobState>();
  private readonly semaphore: Semaphore;
  private readonly inProgress = new Set<Promise<void>>();
  readonly history: RunRecord[] = [];

  constructor(private readonly options: SchedulerOptions) {
    this.semaphore = new Semaphore(options.concurrency);
  }

  add<P>(def: JobDefinition<P>): void {
    if (this.jobs.has(def.name)) throw new Error(`job ${def.name} already exists`);
    if (def.intervalMs <= 0) throw new RangeError('intervalMs must be positive');
    this.jobs.set(def.name, { def, nextRunAt: def.startAt ?? this.options.clock.now(), running: 0 });
  }

  remove(name: string): boolean {
    return this.jobs.delete(name);
  }

  nextRunAt(name: string): number | undefined {
    return this.jobs.get(name)?.nextRunAt;
  }

  /** Starts every job that is due. Called by a timer in production, by hand in tests. */
  tick(): number {
    const now = this.options.clock.now();
    let started = 0;
    for (const state of this.jobs.values()) {
      if (state.nextRunAt > now) continue;
      if (state.running > 0 && !state.def.allowOverlap) continue;

      const scheduledFor = state.nextRunAt;
      state.nextRunAt = nextSlot(scheduledFor, state.def.intervalMs, now);
      this.track(this.run(state, scheduledFor));
      started++;
    }
    return started;
  }

  /** Resolves when every dispatched run has finished. */
  async drain(): Promise<void> {
    while (this.inProgress.size > 0) {
      await Promise.all([...this.inProgress]);
    }
  }

  private track(run: Promise<void>): void {
    this.inProgress.add(run);
    void run.then(() => this.inProgress.delete(run));
  }

  private async run(state: JobState, scheduledFor: number): Promise<void> {
    const { def } = state;
    const { clock, sleep } = this.options;

    await this.semaphore.acquire();
    state.running++;
    const startedAt = clock.now();
    const payload = structuredClone(def.payload);
    try {
      const { attempts } = await runWithRetry(
        (attempt) => def.handler(payload, { attempt, scheduledFor }),
        { maxRetries: def.maxRetries ?? 3, baseDelayMs: def.retryDelayMs ?? 1000, sleep },
      );
      this.history.push({ job: def.name, scheduledFor, startedAt, finishedAt: clock.now(), status: 'succeeded', attempts });
      this.semaphore.release();
    } catch (err) {
      const attempts = err instanceof RetriesExhaustedError ? err.attempts : 1;
      const cause = err instanceof RetriesExhaustedError ? err.lastError : err;
      this.history.push({
        job: def.name,
        scheduledFor,
        startedAt,
        finishedAt: clock.now(),
        status: 'failed',
        attempts,
        error: cause instanceof Error ? cause.message : String(cause),
      });
    } finally {
      state.nextRunAt = clock.now() + def.intervalMs;
      state.running--;
    }
  }
}
