export type FsErrorCode =
  | 'ENOENT' // path does not exist
  | 'ENOTDIR' // expected a directory, found a file
  | 'EISDIR' // expected a file, found a directory
  | 'ENOTEMPTY' // rm of a non-empty directory without recursive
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

interface DirNode {
  kind: 'dir';
  name: string;
  parent: DirNode | null;
  children: Map<string, FsNode>;
  perms: Permissions;
  quota?: number;
}

interface FileNode {
  kind: 'file';
  name: string;
  parent: DirNode;
  content: string;
  perms: Permissions;
}

type FsNode = DirNode | FileNode;

/** Normalise an absolute path into its segments. Handles '.', '..', '//' and a trailing '/'. */
export function normalizePath(path: string): string[] {
  if (typeof path !== 'string' || !path.startsWith('/')) {
    throw new FsError('EINVAL', `path must be absolute: ${String(path)}`);
  }
  const out: string[] = [];
  for (const seg of path.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') out.pop(); // '..' at the root stays at the root, like a real shell
    else out.push(seg);
  }
  return out;
}

const toPath = (segs: string[]) => '/' + segs.join('/');

export class FileSystem {
  private readonly root: DirNode = {
    kind: 'dir',
    name: '',
    parent: null,
    children: new Map(),
    perms: { read: true, write: true },
  };

  // ---------- L1 ----------

  mkdir(path: string): void {
    let dir = this.root;
    for (const seg of normalizePath(path)) {
      const child = dir.children.get(seg);
      if (child?.kind === 'file') throw new FsError('ENOTDIR', `${seg} is a file`);
      if (child) {
        dir = child;
        continue;
      }
      this.requireWrite(dir);
      const created: DirNode = {
        kind: 'dir',
        name: seg,
        parent: dir,
        children: new Map(),
        perms: { read: true, write: true },
      };
      dir.children.set(seg, created);
      dir = created;
    }
  }

  ls(path: string): string[] {
    const node = this.resolve(normalizePath(path));
    if (node.kind === 'file') return [node.name];
    this.requireRead(node);
    return [...node.children.keys()].sort();
  }

  addContentToFile(path: string, content: string): void {
    const segs = normalizePath(path);
    const name = segs.pop();
    if (name === undefined) throw new FsError('EISDIR', 'cannot write to /');
    this.mkdir(toPath(segs));
    const dir = this.resolveDir(segs);
    const existing = dir.children.get(name);
    if (existing?.kind === 'dir') throw new FsError('EISDIR', path);
    if (existing) this.requireWrite(existing);
    else this.requireWrite(dir);
    this.checkQuota(dir, content.length, null);
    if (existing) existing.content += content;
    else dir.children.set(name, { kind: 'file', name, parent: dir, content, perms: { read: true, write: true } });
  }

  readContentFromFile(path: string): string {
    const node = this.resolve(normalizePath(path));
    if (node.kind === 'dir') throw new FsError('EISDIR', path);
    this.requireRead(node);
    return node.content;
  }

  // ---------- L2 ----------

  exists(path: string): boolean {
    return this.lookup(normalizePath(path)) !== undefined;
  }

  mv(src: string, dest: string): void {
    const srcSegs = normalizePath(src);
    if (srcSegs.length === 0) throw new FsError('EINVAL', 'cannot move /');
    const node = this.resolve(srcSegs);

    let destSegs = normalizePath(dest);
    const target = this.lookup(destSegs);
    // `mv a /dir` puts a inside /dir when /dir already exists.
    if (target?.kind === 'dir') destSegs = [...destSegs, node.name];
    else if (target?.kind === 'file' && node.kind === 'dir') throw new FsError('ENOTDIR', dest);

    if (destSegs.join('/') === srcSegs.join('/')) return;
    if (node.kind === 'dir' && isPrefix(srcSegs, destSegs)) {
      throw new FsError('EINVAL', 'cannot move a directory inside itself');
    }

    const newName = destSegs[destSegs.length - 1]!;
    const destDir = this.resolveDir(destSegs.slice(0, -1));
    const replaced = destDir.children.get(newName);
    if (replaced?.kind === 'dir') throw new FsError('EISDIR', toPath(destSegs));

    this.requireWrite(node.parent!);
    this.requireWrite(destDir);
    this.checkQuota(destDir, sizeOf(node) - (replaced ? sizeOf(replaced) : 0), node);

    node.parent!.children.delete(node.name);
    node.name = newName;
    (node as { parent: DirNode }).parent = destDir;
    destDir.children.set(newName, node);
  }

  rm(path: string, opts: { recursive?: boolean } = {}): void {
    const segs = normalizePath(path);
    if (segs.length === 0) throw new FsError('EINVAL', 'cannot remove /');
    const node = this.resolve(segs);
    if (node.kind === 'dir' && node.children.size > 0 && !opts.recursive) {
      throw new FsError('ENOTEMPTY', path);
    }
    this.requireWrite(node.parent!);
    node.parent!.children.delete(node.name);
  }

  // ---------- L3 ----------

  chmod(path: string, perms: Partial<Permissions>): void {
    const node = this.resolve(normalizePath(path));
    node.perms = { ...node.perms, ...perms };
  }

  setQuota(path: string, bytes: number | null): void {
    const node = this.resolve(normalizePath(path));
    if (node.kind !== 'dir') throw new FsError('ENOTDIR', path);
    if (bytes === null) {
      delete node.quota;
      return;
    }
    if (!Number.isFinite(bytes) || bytes < 0) throw new FsError('EINVAL', 'quota must be >= 0');
    if (sizeOf(node) > bytes) throw new FsError('EQUOTA', `${path} already uses more than ${bytes}`);
    node.quota = bytes;
  }

  du(path: string): number {
    return sizeOf(this.resolve(normalizePath(path)));
  }

  find(path: string, glob: string): string[] {
    const startSegs = normalizePath(path);
    const start = this.resolve(startSegs);
    if (start.kind === 'file') throw new FsError('ENOTDIR', path);
    const re = globToRegExp(glob);
    const out: string[] = [];
    const walk = (dir: DirNode, rel: string[]) => {
      if (!dir.perms.read) return; // can't list it, so we can't see inside it
      for (const child of dir.children.values()) {
        const childRel = [...rel, child.name];
        if (re.test(childRel.join('/'))) out.push(toPath([...startSegs, ...childRel]));
        if (child.kind === 'dir') walk(child, childRel);
      }
    };
    walk(start, []);
    return out.sort();
  }

  // ---------- helpers ----------

  private lookup(segs: string[]): FsNode | undefined {
    let node: FsNode = this.root;
    for (const seg of segs) {
      if (node.kind !== 'dir') return undefined;
      const next: FsNode | undefined = node.children.get(seg);
      if (!next) return undefined;
      node = next;
    }
    return node;
  }

  private resolve(segs: string[]): FsNode {
    let node: FsNode = this.root;
    for (const seg of segs) {
      if (node.kind !== 'dir') throw new FsError('ENOTDIR', `${node.name} is a file`);
      const next: FsNode | undefined = node.children.get(seg);
      if (!next) throw new FsError('ENOENT', toPath(segs));
      node = next;
    }
    return node;
  }

  private resolveDir(segs: string[]): DirNode {
    const node = this.resolve(segs);
    if (node.kind !== 'dir') throw new FsError('ENOTDIR', toPath(segs));
    return node;
  }

  private requireRead(node: FsNode): void {
    if (!node.perms.read) throw new FsError('EACCES', `no read permission on ${node.name || '/'}`);
  }

  private requireWrite(node: FsNode): void {
    if (!node.perms.write) throw new FsError('EACCES', `no write permission on ${node.name || '/'}`);
  }

  /**
   * Adding `delta` bytes under `dir` must not push any ancestor over its quota.
   * When moving, ancestors that already contain `moving` are unaffected, so skip them.
   */
  private checkQuota(dir: DirNode, delta: number, moving: FsNode | null): void {
    if (delta <= 0) return;
    for (let d: DirNode | null = dir; d; d = d.parent) {
      if (d.quota === undefined) continue;
      if (moving && contains(d, moving)) continue;
      if (sizeOf(d) + delta > d.quota) throw new FsError('EQUOTA', `quota of ${d.name || '/'} exceeded`);
    }
  }
}

function sizeOf(node: FsNode): number {
  if (node.kind === 'file') return node.content.length;
  let total = 0;
  for (const child of node.children.values()) total += sizeOf(child);
  return total;
}

function contains(dir: DirNode, node: FsNode): boolean {
  for (let p: DirNode | null = node.parent; p; p = p.parent) if (p === dir) return true;
  return false;
}

function isPrefix(prefix: string[], segs: string[]): boolean {
  return prefix.length <= segs.length && prefix.every((s, i) => segs[i] === s);
}

/** `*` = any chars except '/', `?` = one char except '/', `**` = any number of whole segments. */
export function globToRegExp(glob: string): RegExp {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i]!;
    if (c === '*' && glob[i + 1] === '*') {
      if (glob[i + 2] === '/') {
        re += '(?:.*/)?';
        i += 2;
      } else {
        re += '.*';
        i += 1;
      }
    } else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else re += c.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`);
}
