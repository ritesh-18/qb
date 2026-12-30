// Write your solution here. Keep exported names and signatures.

export type GatewayRequest = { apiKey: string; model: string; prompt: string; maxTokens?: number };
export type ProviderRequest = { model: string; prompt: string; maxTokens: number };
export type ProviderResponse = { text: string; inputTokens: number; outputTokens: number };

export interface Provider {
  name: string;
  models: string[];
  complete(req: ProviderRequest): Promise<ProviderResponse>;
}

export type GatewayResponse = {
  text: string;
  provider: string;
  model: string;
  cached: boolean;
  usage: { inputTokens: number; outputTokens: number };
};

export class GatewayError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'GatewayError';
  }
}

export interface KeyConfig {
  id: string;
  allowedModels?: string[];
  rateLimit?: { capacity: number; refillPerSec: number };
}

export interface Context {
  req: GatewayRequest;
  key?: KeyConfig; // set by auth
  attempts: number; // provider calls made
}

export type Handler = (ctx: Context) => Promise<GatewayResponse>;
export type Middleware = (ctx: Context, next: () => Promise<GatewayResponse>) => Promise<GatewayResponse>;

export interface LogEntry {
  ts: number;
  keyId: string | null;
  model: string;
  status: number;
  code?: string;
  provider?: string;
  cached: boolean;
  attempts: number;
  latencyMs: number;
}

export interface Usage {
  requests: number;
  cacheHits: number;
  errors: number;
  inputTokens: number;
  outputTokens: number;
}

export interface GatewayOptions {
  keys: Record<string, KeyConfig>; // raw API key → config
  providers: Provider[];
  defaultMaxTokens?: number; // default 256
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  rateLimit?: { capacity: number; refillPerSec: number }; // L2
  retry?: { retries: number; baseDelayMs: number }; // L2
  cacheTtlMs?: number; // L2
  middlewares?: Middleware[]; // L2
  log?: (entry: LogEntry) => void; // L3
}

// L2
export function compose(middlewares: Middleware[], final: Handler): Handler {
  throw new Error('TODO');
}

export class Gateway {
  constructor(opts: GatewayOptions) {
    throw new Error('TODO: implement Gateway');
  }

  // L1
  handle(req: GatewayRequest): Promise<GatewayResponse> {
    throw new Error('TODO');
  }

  // L3
  usage(keyId: string): Usage {
    throw new Error('TODO');
  }
}
