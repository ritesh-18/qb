/** Base class for everything the repository throws. */
export class RepositoryError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RepositoryError';
  }
}

/** The row does not exist. Safe to remember for a short time. */
export class NotFoundError extends RepositoryError {
  constructor(what: string) {
    super(`${what} not found`);
    this.name = 'NotFoundError';
  }
}

/** Timeout, connection reset, failover... The row may well exist. Never cache this. */
export class TransientError extends RepositoryError {
  constructor(message = 'database temporarily unavailable') {
    super(message);
    this.name = 'TransientError';
  }
}

export function isNotFound(err: unknown): boolean {
  return err instanceof RepositoryError;
}
