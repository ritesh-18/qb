# 082 · In-memory file system

**Topic:** LLD, trees, path handling · **Asked at:** Amazon, Google, Microsoft, Dropbox, Atlassian

Build a small in-memory file system: directories, files, moving, deleting, permissions and quotas. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 082                # your code
npm run test:solution -- 082   # the reference solution
```

Every error is an `FsError` with a `code` field, and its message starts with that code (for example `"ENOENT: /missing"`).

| Code | When |
| --- | --- |
| `ENOENT` | A path (or a parent of it) doesn't exist. |
| `ENOTDIR` | A directory was expected but a file is in the way. |
| `EISDIR` | A file was expected but the path is a directory. |
| `ENOTEMPTY` | `rm` of a non-empty directory without `recursive`. |
| `EINVAL` | A relative path, or an impossible operation (moving or removing `/`). |
| `EACCES` | Permission denied (L3). |
| `EQUOTA` | A quota would be exceeded (L3). |

---

## L1 · Directories and files

```ts
const fs = new FileSystem();
fs.mkdir('/a/b/c');                      // like mkdir -p
fs.addContentToFile('/a/b/notes.txt', 'hi');
fs.addContentToFile('/a/b/notes.txt', ' there');   // appends
fs.ls('/a/b');                           // ['c', 'notes.txt']
fs.ls('/a/b/notes.txt');                 // ['notes.txt']
fs.readContentFromFile('/a/b/notes.txt'); // 'hi there'
```

- All paths are absolute. A path that doesn't start with `/` throws `EINVAL`.
- `mkdir(path)` creates every missing directory on the way. Existing directories are fine. A file in the way throws `ENOTDIR`.
- `ls(path)` on a directory returns child names sorted with the default string sort. On a file it returns `[fileName]`. A missing path throws `ENOENT`.
- `addContentToFile(path, content)` creates the file (and missing parent directories) or appends to it. If the path is a directory, throw `EISDIR`.
- `readContentFromFile(path)` returns the content. Directories throw `EISDIR`, missing paths `ENOENT`.

## L2 · Messy paths, `mv`, `rm`

- Export `normalizePath(path): string[]`. It returns the segments of an absolute path: `'.'` and empty segments are dropped, `'..'` removes the previous segment, and `'..'` at the root stays at the root. `normalizePath('/a/./b/../c/')` is `['a', 'c']` and `normalizePath('/')` is `[]`.
- Every method accepts un-normalised paths.
- `exists(path)` returns a boolean and never throws for a missing path.
- `mv(src, dest)`:
  - If `dest` is an existing directory, `src` moves **inside** it, keeping its name.
  - Otherwise `src` is moved and renamed to `dest`. The parent of `dest` must exist (`ENOENT`). An existing file at `dest` is replaced by a moved file.
  - Moving a directory inside itself, or moving `/`, throws `EINVAL`.
- `rm(path, { recursive? })` removes a file or a directory. A non-empty directory without `recursive: true` throws `ENOTEMPTY`. Removing `/` throws `EINVAL`.

## L3 · Permissions, quotas, `find`

- Every node has `{ read, write }` permissions, both `true` by default. `chmod(path, partial)` changes them.
  - `ls` of a directory and `readContentFromFile` need **read** on that node.
  - Creating a file or directory, and `rm`/`mv`, need **write** on the parent directory (both parents for `mv`).
  - Appending to an existing file needs **write** on the file itself.
  - Failures throw `EACCES`.
- `setQuota(dirPath, bytes | null)` limits the total size of all files under a directory (size = `content.length`). `null` removes the quota. A non-directory throws `ENOTDIR`, and a quota smaller than current usage throws `EQUOTA`.
- Any write or move that would push **any** ancestor directory over its quota throws `EQUOTA` and changes nothing. A move inside a directory doesn't count against that directory's quota again.
- `du(path)` returns the total bytes of a file or subtree.
- Export `globToRegExp(glob)`: `*` matches any characters except `/`, `?` matches one character except `/`, and `**/` matches zero or more whole directories. Everything else is literal.
- `find(dir, glob)` walks the subtree under `dir` and returns the **absolute** paths (sorted) of all files and directories whose path **relative to `dir`** matches the glob. Directories without read permission are skipped.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
