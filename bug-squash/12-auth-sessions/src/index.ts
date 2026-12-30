export { AuthError } from './types';
export type { User, Session, AuthConfig, AuthDeps, LoginResult } from './types';
export { hashPassword, verifyPassword, isStrongEnough, MIN_PASSWORD_LENGTH } from './passwords';
export { AuthStore, normalizeEmail } from './store';
export { AuthService, DEFAULT_CONFIG } from './auth';
