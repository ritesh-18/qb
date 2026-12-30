// Write your solution here. Keep exported names and signatures.

export type Doc = { id: string; content: string };
export type DeadLetter = { doc: Doc; error: string; attempts: number };
export type Progress = {
  total: number;
  queued: number;
  inFlight: number;
  succeeded: number;
  failed: number;
  skipped: number;
};

export type QueueOptions = {
  process: (doc: Doc, attempt: number) => Promise<void>;
  concurrency: number;
  maxAttempts?: number; // L2, default 3
  backoffMs?: (attempt: number) => number; // L2, default 100 * 2^(attempt-1)
  sleep?: (ms: number) => Promise<void>; // L2, default: real setTimeout
  hash?: (content: string) => string; // L3, default: sha256 hex
};

export class IngestionQueue {
  constructor(opts: QueueOptions) {
    throw new Error('TODO: implement IngestionQueue');
  }

  // L1 (L3: may return 'duplicate')
  enqueue(doc: Doc): 'queued' | 'duplicate' {
    throw new Error('TODO');
  }

  drain(): Promise<void> {
    throw new Error('TODO');
  }

  // L2
  deadLetters(): DeadLetter[] {
    throw new Error('TODO');
  }

  retryDeadLetters(): number {
    throw new Error('TODO');
  }

  // L3
  progress(): Progress {
    throw new Error('TODO');
  }

  onProgress(listener: (p: Progress) => void): () => void {
    throw new Error('TODO');
  }
}
