// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface FetchResult {
  status: number;
  links: string[];
}

export type Fetcher = (url: string) => Promise<FetchResult>;

export interface CrawlerOptions {
  fetch: Fetcher;
  maxDepth: number;
  maxPages?: number;
  // L2
  concurrency?: number; // default 1
  politenessDelayMs?: number; // default 0
  now?: () => number; // default Date.now
  sleep?: (ms: number) => Promise<void>; // default: setTimeout
  // L3
  robots?: (host: string) => Promise<string[]>; // disallowed path prefixes
  score?: (url: string, depth: number) => number; // higher is fetched first
}

export interface CrawlResult {
  visited: string[];
  failed: string[];
  blocked: string[]; // L3
  depthOf: Record<string, number>;
}

// L3
export interface FrontierItem {
  url: string;
  depth: number;
}

// L3
export interface CrawlState {
  frontier: FrontierItem[];
  seen: string[];
  visited: string[];
  failed: string[];
  blocked: string[];
  depthOf: Record<string, number>;
}

export function normalizeUrl(url: string, base?: string): string | null {
  throw new Error('TODO');
}

export class Crawler {
  constructor(options: CrawlerOptions) {
    throw new Error('TODO: implement Crawler');
  }

  crawl(seeds: string[]): Promise<CrawlResult> {
    throw new Error('TODO');
  }

  // L3
  checkpoint(): CrawlState {
    throw new Error('TODO');
  }

  resume(state: CrawlState): Promise<CrawlResult> {
    throw new Error('TODO');
  }
}
