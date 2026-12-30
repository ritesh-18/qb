// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type FsErrorCode =
  | 'ENOENT' // path does not exist
  | 'ENOTDIR' // expected a directory, found a file
  | 'EISDIR' // expected a file, found a directory
  | 'ENOTEMPTY' // rm of a non-empty directory without recursive (L2)
  | 'EINVAL' // bad path or impossible operation
  | 'EACCES' // permission denied (L3)
  | 'EQUOTA'; // directory quota exceeded (L3)

export class FsError extends Error {
  constructor(
    readonly code: FsErrorCode,
    message: string,
  ) {
    super(`${code}: ${message}`);
    this.name = 'FsError';
  }
}

export interface Permissions {
  read: boolean;
  write: boolean;
}

// L2: '.', '..', '//' and trailing '/' handling. Returns the path segments.
export function normalizePath(path: string): string[] {
  throw new Error('TODO');
}

// L3: '*', '?' and '**' glob matching against a relative path.
export function globToRegExp(glob: string): RegExp {
  throw new Error('TODO');
}

export class FileSystem {
  constructor() {
    throw new Error('TODO: implement FileSystem');
  }

  // L1
  mkdir(path: string): void {
    throw new Error('TODO');
  }

  ls(path: string): string[] {
    throw new Error('TODO');
  }

  addContentToFile(path: string, content: string): void {
    throw new Error('TODO');
  }

  readContentFromFile(path: string): string {
    throw new Error('TODO');
  }

  // L2
  exists(path: string): boolean {
    throw new Error('TODO');
  }

  mv(src: string, dest: string): void {
    throw new Error('TODO');
  }

  rm(path: string, opts?: { recursive?: boolean }): void {
    throw new Error('TODO');
  }

  // L3
  chmod(path: string, perms: Partial<Permissions>): void {
    throw new Error('TODO');
  }

  setQuota(path: string, bytes: number | null): void {
    throw new Error('TODO');
  }

  du(path: string): number {
    throw new Error('TODO');
  }

  find(path: string, glob: string): string[] {
    throw new Error('TODO');
  }
}
