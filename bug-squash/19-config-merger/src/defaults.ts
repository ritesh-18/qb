export type Environment = 'development' | 'staging' | 'production';

export interface AppConfig {
  env: Environment;
  server: { host: string; port: number; requestTimeoutMs: number };
  db: { host: string; port: number; name: string; password: string; poolSize: number; retries: number; ssl: boolean };
  features: { newCheckout: boolean; upiAutopay: boolean };
  cors: { origins: string[] };
  payments: { provider: string; currency: string; maxRefundPaise: number };
}

/** Lowest-priority layer. Overridden by the config file, which is overridden by environment variables. */
export const DEFAULT_CONFIG: AppConfig = {
  env: 'development',
  server: { host: '0.0.0.0', port: 8080, requestTimeoutMs: 15_000 },
  db: { host: 'localhost', port: 5432, name: 'shop', password: '', poolSize: 10, retries: 0, ssl: false },
  features: { newCheckout: true, upiAutopay: false },
  cors: { origins: ['http://localhost:3000', 'http://localhost:5173'] },
  payments: { provider: 'razorpay', currency: 'INR', maxRefundPaise: 5_000_000 },
};
