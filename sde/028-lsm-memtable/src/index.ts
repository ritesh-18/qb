// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type RunEntry = [key: string, value: string | null]; // null = tombstone (L2)

export interface LSMOptions {
  memtableLimit: number;
  bloomBitsPerKey?: number; // L3, default 10
}

// L3
export interface LSMStats {
  runSearches: number; // binary searches performed inside runs by get()
  bloomSkips: number; // runs skipped by get() because their bloom filter said "definitely not here"
}

export class LSMTree {
  constructor(opts: LSMOptions) {
    throw new Error('TODO: implement LSMTree');
  }

  get memtableSize(): number {
    throw new Error('TODO');
  }

  get runCount(): number {
    throw new Error('TODO');
  }

  /** Copies of the runs, newest first; each run sorted by key. */
  runs(): RunEntry[][] {
    throw new Error('TODO');
  }

  put(key: string, value: string): void {
    throw new Error('TODO');
  }

  get(key: string): string | undefined {
    throw new Error('TODO');
  }

  flush(): void {
    throw new Error('TODO');
  }

  // L2
  delete(key: string): void {
    throw new Error('TODO');
  }

  scan(start: string, end: string): Array<[string, string]> {
    throw new Error('TODO');
  }

  // L3
  compact(): void {
    throw new Error('TODO');
  }

  stats(): LSMStats {
    throw new Error('TODO');
  }
}
