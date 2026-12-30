import { isPlainObject, type Json } from './merge';

const SECRET_KEYS = /password|secret|token|apiKey/i;

/** A copy of the config that is safe to log at startup. Secrets show as '***' (or '' when unset). */
export function redactSecrets(config: object): Json {
  const out: Json = {};
  for (const [key, value] of Object.entries(config)) {
    if (isPlainObject(value)) out[key] = redactSecrets(value);
    else if (SECRET_KEYS.test(key)) out[key] = value ? '***' : '';
    else out[key] = Array.isArray(value) ? [...value] : value;
  }
  return out;
}
