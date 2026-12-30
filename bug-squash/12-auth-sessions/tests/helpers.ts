import { AuthService, type AuthConfig } from '../src/index';

export const MINUTE = 60_000;

/** An AuthService with a fake clock and predictable tokens and salts. */
export function setup(config: Partial<AuthConfig> = {}) {
  let now = Date.UTC(2026, 0, 15, 9, 0, 0); // 15 Jan 2026, 14:30 IST
  let tokenCounter = 0;
  let saltCounter = 0;
  const auth = new AuthService(
    {
      now: () => now,
      generateToken: () => `tok_${++tokenCounter}`,
      generateSalt: () => `salt${++saltCounter}`,
    },
    config,
  );
  return {
    auth,
    advance(ms: number) {
      now += ms;
    },
    now: () => now,
  };
}

export const PASSWORD = 'chai4ever';
