import { describe, it, expect, beforeEach } from 'vitest';
import { FileSystem, FsError, normalizePath, globToRegExp } from '../src/index';

let fs: FileSystem;
beforeEach(() => {
  fs = new FileSystem();
});

describe('L1 · mkdir -p, ls, files', () => {
  it('mkdir creates every missing parent, and ls lists names sorted', () => {
    fs.mkdir('/a/b/c');
    fs.mkdir('/a/zeta');
    fs.mkdir('/a/alpha');
    expect(fs.ls('/')).toEqual(['a']);
    expect(fs.ls('/a')).toEqual(['alpha', 'b', 'zeta']);
    expect(fs.ls('/a/b/c')).toEqual([]);
  });

  it('mkdir on an existing directory is a no-op', () => {
    fs.mkdir('/a/b');
    fs.mkdir('/a/b');
    fs.mkdir('/a');
    expect(fs.ls('/a')).toEqual(['b']);
  });

  it('addContentToFile creates the file and parents, then appends', () => {
    fs.addContentToFile('/docs/notes.txt', 'hello');
    fs.addContentToFile('/docs/notes.txt', ' world');
    expect(fs.readContentFromFile('/docs/notes.txt')).toBe('hello world');
    expect(fs.ls('/docs')).toEqual(['notes.txt']);
  });

  it('ls on a file returns just its name', () => {
    fs.addContentToFile('/a/b/file.md', 'x');
    expect(fs.ls('/a/b/file.md')).toEqual(['file.md']);
  });

  it('reports ENOENT, EISDIR and ENOTDIR with FsError', () => {
    fs.mkdir('/dir');
    fs.addContentToFile('/dir/f', 'x');
    expect(() => fs.ls('/missing')).toThrow(/ENOENT/);
    expect(() => fs.readContentFromFile('/dir')).toThrow(/EISDIR/);
    expect(() => fs.mkdir('/dir/f/sub')).toThrow(/ENOTDIR/);
    expect(() => fs.addContentToFile('/dir', 'x')).toThrow(/EISDIR/);
    try {
      fs.readContentFromFile('/nope');
    } catch (e) {
      expect(e).toBeInstanceOf(FsError);
      expect((e as FsError).code).toBe('ENOENT');
    }
  });

  it('rejects relative paths', () => {
    expect(() => fs.mkdir('a/b')).toThrow(/EINVAL/);
  });
});

describe('L2 · normalisation, mv, rm', () => {
  it('normalizePath handles ., .., double slashes and climbing above root', () => {
    expect(normalizePath('/a/./b/../c/')).toEqual(['a', 'c']);
    expect(normalizePath('//a//b')).toEqual(['a', 'b']);
    expect(normalizePath('/../../x')).toEqual(['x']);
    expect(normalizePath('/')).toEqual([]);
  });

  it('every method accepts un-normalised paths', () => {
    fs.mkdir('/a/b/../c');
    expect(fs.ls('/a')).toEqual(['c']);
    fs.addContentToFile('/a/./c/../c/f.txt', 'hi');
    expect(fs.readContentFromFile('/a/c/f.txt')).toBe('hi');
    expect(fs.exists('/a/b')).toBe(false);
    expect(fs.exists('/a/c/f.txt')).toBe(true);
  });

  it('mv renames a file, or moves it into an existing directory', () => {
    fs.addContentToFile('/src/a.txt', 'A');
    fs.mkdir('/dst');
    fs.mv('/src/a.txt', '/src/b.txt');
    expect(fs.ls('/src')).toEqual(['b.txt']);
    fs.mv('/src/b.txt', '/dst');
    expect(fs.readContentFromFile('/dst/b.txt')).toBe('A');
    expect(fs.ls('/src')).toEqual([]);
  });

  it('mv moves a whole directory tree', () => {
    fs.addContentToFile('/proj/src/index.ts', 'code');
    fs.mv('/proj', '/renamed');
    expect(fs.exists('/proj')).toBe(false);
    expect(fs.readContentFromFile('/renamed/src/index.ts')).toBe('code');
  });

  it('mv refuses to move a directory into itself, or into a missing parent', () => {
    fs.mkdir('/a/b');
    expect(() => fs.mv('/a', '/a/b/c')).toThrow(/EINVAL/);
    expect(() => fs.mv('/a', '/nope/x')).toThrow(/ENOENT/);
    expect(() => fs.mv('/', '/x')).toThrow(/EINVAL/);
    expect(fs.ls('/a')).toEqual(['b']);
  });

  it('rm deletes files; non-empty dirs need recursive', () => {
    fs.addContentToFile('/a/b/f', 'x');
    fs.mkdir('/a/empty');
    fs.rm('/a/empty');
    expect(() => fs.rm('/a')).toThrow(/ENOTEMPTY/);
    fs.rm('/a', { recursive: true });
    expect(fs.ls('/')).toEqual([]);
    expect(() => fs.rm('/')).toThrow(/EINVAL/);
    expect(() => fs.rm('/a')).toThrow(/ENOENT/);
  });
});

describe('L3 · permissions, quotas, find', () => {
  it('read permission guards ls and read; write guards creating and appending', () => {
    fs.addContentToFile('/secret/key', 'k');
    fs.chmod('/secret/key', { read: false });
    expect(() => fs.readContentFromFile('/secret/key')).toThrow(/EACCES/);
    fs.chmod('/secret', { read: false, write: false });
    expect(() => fs.ls('/secret')).toThrow(/EACCES/);
    expect(() => fs.addContentToFile('/secret/new', 'x')).toThrow(/EACCES/);
    expect(() => fs.mkdir('/secret/sub')).toThrow(/EACCES/);
    expect(() => fs.rm('/secret/key')).toThrow(/EACCES/);
    // appending to an existing writable file only needs write on the file
    expect(() => fs.addContentToFile('/secret/key', 'more')).not.toThrow();
  });

  it('quota limits the total bytes of a subtree and leaves content unchanged on failure', () => {
    fs.mkdir('/home/ana');
    fs.setQuota('/home', 10);
    fs.addContentToFile('/home/ana/a.txt', '123456');
    expect(fs.du('/home')).toBe(6);
    expect(() => fs.addContentToFile('/home/ana/a.txt', '12345')).toThrow(/EQUOTA/);
    expect(fs.readContentFromFile('/home/ana/a.txt')).toBe('123456');
    fs.addContentToFile('/home/ana/b.txt', '1234'); // exactly at the limit is fine
    expect(fs.du('/home')).toBe(10);
  });

  it('quota is checked when moving data in, but not for moves inside the same quota dir', () => {
    fs.setQuota('/', 1000);
    fs.mkdir('/small');
    fs.setQuota('/small', 3);
    fs.addContentToFile('/big/file', '12345');
    expect(() => fs.mv('/big/file', '/small/file')).toThrow(/EQUOTA/);
    expect(fs.exists('/big/file')).toBe(true);
    fs.addContentToFile('/small/a/x', '123');
    fs.mkdir('/small/b');
    expect(() => fs.mv('/small/a/x', '/small/b')).not.toThrow();
    expect(() => fs.setQuota('/small', 2)).toThrow(/EQUOTA/);
  });

  it('globToRegExp: * stays in one segment, ** spans segments', () => {
    expect(globToRegExp('*.ts').test('index.ts')).toBe(true);
    expect(globToRegExp('*.ts').test('src/index.ts')).toBe(false);
    expect(globToRegExp('**/*.ts').test('index.ts')).toBe(true);
    expect(globToRegExp('**/*.ts').test('a/b/index.ts')).toBe(true);
    expect(globToRegExp('file?.md').test('file1.md')).toBe(true);
    expect(globToRegExp('a.b').test('axb')).toBe(false);
  });

  it('find returns sorted absolute paths of files and dirs matching the glob', () => {
    fs.addContentToFile('/repo/src/index.ts', '');
    fs.addContentToFile('/repo/src/util/math.ts', '');
    fs.addContentToFile('/repo/README.md', '');
    fs.mkdir('/repo/src/tests');
    expect(fs.find('/repo', '**/*.ts')).toEqual(['/repo/src/index.ts', '/repo/src/util/math.ts']);
    expect(fs.find('/repo', '*')).toEqual(['/repo/README.md', '/repo/src']);
    expect(fs.find('/repo/src', 't*')).toEqual(['/repo/src/tests']);
    expect(fs.find('/repo', '**/nothing')).toEqual([]);
  });
});
