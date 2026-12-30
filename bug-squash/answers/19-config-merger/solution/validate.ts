import type { AppConfig } from './defaults';
import type { Json } from './merge';

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

const ENVIRONMENTS = ['development', 'staging', 'production'];

export function validateConfig(raw: Json): AppConfig {
  const config = raw as unknown as AppConfig;
  const errors: string[] = [];

  if (!ENVIRONMENTS.includes(config.env)) errors.push(`env must be one of ${ENVIRONMENTS.join(', ')}`);
  const port = config.server.port;
  if (!Number.isInteger(port) || port < 1 || port > 65535) errors.push('server.port must be an integer from 1 to 65535');
  if (!Number.isInteger(config.db.poolSize) || config.db.poolSize < 1) errors.push('db.poolSize must be a positive integer');
  if (!Array.isArray(config.cors.origins)) errors.push('cors.origins must be a list');
  if (config.env === 'production') {
    if (!config.db.password) errors.push('db.password is required in production');
    if (!config.db.ssl) errors.push('db.ssl must be on in production');
    if (Array.isArray(config.cors.origins) && config.cors.origins.includes('*')) errors.push('cors.origins cannot be * in production');
  }

  if (errors.length > 0) throw new ConfigError(errors.join('; '));
  return config;
}
