# 082 · In-memory file system: Solution and analysis

## Why interviewers ask this

- **It's a tree problem dressed up as a product.** You need a clean node model (directory vs file), a way to walk a path, and recursion for sizes and search. Interviewers watch whether you pick a tree of maps, or try to fake it with a flat `Map<string, string>` of full paths (which makes `ls`, `mv` and `rm -r` painful).
- **Path handling is where real bugs live.** `..`, `//`, trailing slashes and `mv a a/b` are exactly the edge cases that cause security issues in real systems (path traversal bugs in file upload handlers are a classic). Handling them in one function is a sign of maturity.
- **It grows naturally.** Permissions and quotas show up in Google Drive, Dropbox, S3 bucket policies and Linux itself. `find` with a glob shows up in every build tool (`tsconfig` `include`, `.gitignore`).

**At SDE-2 level, they expect you to:** design the node types and the path walker in the first 10 minutes, get L1 bug-free, write `mv` and `rm` with correct edge cases, and discuss permissions and quotas clearly even if you don't finish every line of L3.

## The key idea

A file system is a **tree**. Each directory holds a `Map<name, node>`. Every operation is "normalise the path, walk the tree, then act on one node".

```
 /                          normalizePath('/a/./b/../c/') → ['a', 'c']
 └── a (dir)
     ├── b (dir)            resolve(['a','c']):
     │   └── notes.txt        root → children.get('a') → children.get('c')
     └── c (dir)
```

Three helpers do most of the work:

- `normalizePath(path)` turns any absolute path into clean segments. Everything else uses segments, never raw strings.
- `lookup(segs)` returns the node or `undefined`. Used by `exists` and `mv`, where "missing" is a normal answer.
- `resolve(segs)` returns the node or throws the right `FsError` (`ENOENT` or `ENOTDIR`).

Each node keeps a `parent` pointer. That makes `mv`, `rm`, quota checks (walk up to the root) and "is this inside that?" cheap.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `mkdir -p`, `ls`, append, read | Tree of `Map`s. Separate `DirNode` and `FileNode` types with a `kind` tag, so TypeScript forces you to handle both. |
| L2 | `..` handling, `mv`, `rm -r` | One `normalizePath`. `mv` is "unlink from old parent, relink to new parent". Moving a node moves its whole subtree for free. |
| L3 | permissions, quotas, `find` | Permission checks in two small helpers. Quota check walks **up** from the target directory. Glob is compiled to a regex once, then the tree is walked. |

### Why a tree of maps, not a flat map of paths?

A flat `Map<'/a/b/c', node>` makes lookups O(1), but `ls('/a')` has to scan every key, and `mv('/a', '/x')` has to rewrite every key that starts with `/a/`. In the tree, `mv` of a directory with a million files is one pointer change. Real file systems (ext4, NTFS) also store directories as entries that point at child nodes (inodes).

### Why `mv` is subtle

- `mv a /dir` where `/dir` exists means "put `a` inside `/dir`". Where `/dir` doesn't exist it means "rename `a` to `dir`". Unix `mv` works the same way.
- Moving `/a` into `/a/b/c` would create a cycle and detach the subtree from the root. Check "is the destination inside the source?" with a segment prefix test, not a string `startsWith` (`/ab` starts with `/a` as a string but isn't inside it).
- Check everything (permissions, quota, conflicts) **before** changing anything, so a failed `mv` leaves the tree untouched.

### Quotas: who pays for a move?

When a file moves from `/home/ana/a` to `/home/ana/b`, the `/home` quota is unaffected: the bytes were already counted there. So `checkQuota` walks up from the destination and **skips any ancestor that already contains the moving node**. Forgetting this makes a full directory unable to reorganise itself.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
export function normalizePath(path: string): string[] {
  if (!path.startsWith('/')) throw new FsError('EINVAL', `path must be absolute: ${path}`);
  const out: string[] = [];
  for (const seg of path.split('/')) {
    if (seg === '' || seg === '.') continue;
    if (seg === '..') out.pop();          // '..' at the root stays at the root
    else out.push(seg);
  }
  return out;
}

mv(src: string, dest: string): void {
  const srcSegs = normalizePath(src);
  if (srcSegs.length === 0) throw new FsError('EINVAL', 'cannot move /');
  const node = this.resolve(srcSegs);
  let destSegs = normalizePath(dest);
  const target = this.lookup(destSegs);
  if (target?.kind === 'dir') destSegs = [...destSegs, node.name];   // move inside
  if (node.kind === 'dir' && isPrefix(srcSegs, destSegs)) throw new FsError('EINVAL', 'into itself');
  const destDir = this.resolveDir(destSegs.slice(0, -1));
  // ...permission and quota checks first, then:
  node.parent!.children.delete(node.name);
  node.name = destSegs[destSegs.length - 1]!;
  node.parent = destDir;
  destDir.children.set(node.name, node);
}

private checkQuota(dir: DirNode, delta: number, moving: FsNode | null): void {
  for (let d: DirNode | null = dir; d; d = d.parent) {
    if (d.quota === undefined || (moving && contains(d, moving))) continue;
    if (sizeOf(d) + delta > d.quota) throw new FsError('EQUOTA', `quota of ${d.name || '/'} exceeded`);
  }
}

// '**/' → zero or more directories, '*' → within one segment, '?' → one char
export function globToRegExp(glob: string): RegExp { /* ... */ }
```

## Complexity

Let `d` be the path depth, `k` the number of children of a directory, and `n` the number of nodes in a subtree.

| Operation | Time | Notes |
| --- | --- | --- |
| `mkdir`, `addContentToFile` (no quota), `readContentFromFile`, `exists` | O(d) | Plus O(content) to append. |
| `ls` | O(d + k log k) | Sorting the names. Keep children in a sorted structure if `ls` is hot. |
| `mv` | O(d) | Plus the quota check below. The subtree moves by pointer. |
| `rm -r` | O(d) | Detaching is O(1). The garbage collector frees the subtree. |
| `du`, quota check | O(n) per quota directory | Cache sizes per directory to make this O(d) (see follow-ups). |
| `find` | O(n · glob) | Every node is visited once. |
| Space | O(total nodes + total content) | |

## Common mistakes

1. **Storing full path strings as keys.** It makes `mv` and `rm -r` O(total files) and invites prefix bugs.
2. **Using `startsWith` on strings to check "inside".** `/ab` is not inside `/a`. Compare segments.
3. **Not handling `..` above the root.** `/../../etc` should resolve to `/etc`, never throw or escape.
4. **Changing state before validating.** A `mv` that fails the quota check halfway leaves a node detached from the tree.
5. **Double-counting quota on internal moves.** A move inside `/home` must not count against `/home` again.
6. **Making `ls` on a file throw.** The classic LeetCode version (588) returns `[fileName]`.
7. **Translating a glob with string replace in the wrong order.** Replacing `*` before `**` turns `**` into `[^/]*[^/]*`, which never crosses `/`. Scan character by character.
8. **Forgetting to escape `.` in the glob.** `a.b` would then match `axb`.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| mkdir creates every missing parent, ls sorted | The `-p` behaviour and the sort order. |
| mkdir on an existing directory is a no-op | Idempotence. |
| addContentToFile appends | Append, not overwrite, and parents are created. |
| ls on a file | The LeetCode-style special case. |
| ENOENT, EISDIR, ENOTDIR | Errors are typed and specific. |
| normalizePath cases | `.`, `..`, `//`, trailing slash, climbing above root. |
| every method accepts un-normalised paths | Normalisation is applied everywhere, not just in one method. |
| mv renames, or moves into a directory | Both meanings of `mv`. |
| mv moves a whole tree | Subtrees move with their parent. |
| mv into itself / missing parent / root | The cycle check, and that a failed `mv` changes nothing. |
| rm with and without recursive | `ENOTEMPTY`, root protection, `ENOENT` after removal. |
| permissions | Read vs write, parent vs node rules. |
| quota on write | Exact limit is allowed, over the limit fails and leaves content unchanged. |
| quota on move | Moving in counts, moving inside the same quota directory doesn't. |
| globToRegExp | `*` vs `**`, `?`, and escaping of `.`. |
| find | Relative matching, absolute sorted output, files and dirs. |

## How to test

```bash
cd practice/sde
npm test -- 082
npx vitest 082                  # watch mode
npx vitest run 082 -t "L2"      # one level
npm run test:solution -- 082
```

## Follow-up questions to expect

- **"`du` and quota checks are O(n). Make them fast."** Store a cached `size` on every directory. On every write or move, add the delta to each ancestor (O(depth)). Then quota checks read one number per ancestor. This is what real quota systems do: they keep counters, they don't rescan.
- **"How would you support hard links and symlinks?"** Hard links: separate the name (a directory entry) from the file data (an inode), and let several entries point at one inode with a reference count. Symlinks: a node holding a target path that `resolve` follows, with a hop limit (Linux uses 40) to stop loops.
- **"Make it concurrent / multi-user."** Lock per directory, always acquiring locks in a fixed order (for example, by path) to avoid deadlock during `mv` between two directories. Or do what many distributed stores do: make metadata changes go through one coordinator.
- **"How does S3 or Google Drive differ?"** S3 is a flat key-value store: "folders" are just key prefixes, so renaming a folder means copying every object. Google Drive stores files with parent IDs, closer to this tree. That difference is why "rename folder" is instant in Drive and slow in S3.
- **"Large files?"** Don't store content as one string. Split it into fixed-size blocks and keep a list of block IDs per file, so appends and random reads don't copy the whole file.
- **"How would you persist this?"** Write each operation to an append-only log before applying it (a write-ahead log), and snapshot the tree periodically. On restart, load the snapshot and replay the log.
