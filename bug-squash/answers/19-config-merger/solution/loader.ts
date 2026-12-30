import { DEFAULT_CONFIG, type AppConfig } from './defaults';
import { envOverrides } from './env';
import { deepMerge, isPlainObject, type Json } from './merge';
import { ConfigError, validateConfig } from './validate';

export interface LoadOptions {
  /** Parsed contents of config/<env>.json, if there is one. */
  file?: Json;
  /** Usually process.env. */
  env?: Record<string, string | undefined>;
}

export function parseConfigFile(text: string): Json {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    throw new ConfigError(`config file is not valid JSON: ${(err as Error).message}`);
  }
  if (!isPlainObject(parsed)) throw new ConfigError('config file must contain a JSON object');
  return parsed;
}

/** Priority, lowest to highest: defaults, config file, environment variables. */
export function loadConfig(options: LoadOptions = {}): AppConfig {
  const base = deepMerge(DEFAULT_CONFIG as unknown as Json, options.file ?? {});
  const overrides = envOverrides(options.env ?? {}, base);
  const merged = deepMerge(base, overrides);
  return validateConfig(structuredClone(merged));
}
