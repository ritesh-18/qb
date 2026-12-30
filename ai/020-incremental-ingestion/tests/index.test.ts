import { describe, it, expect, vi } from 'vitest';
import { Ingestor, sha256, chunkText, type Embedder } from '../src/index';

/** A fake embedder: the vector records the model and the text, so tests can see what was embedded by whom. */
function fakeEmbedder(model: string) {
  const embed = vi.fn(async (texts: string[]) => texts.map((t) => [model === 'v1' ? 1 : 2, t.length, t.charCodeAt(0)]));
  const embedder: Embedder = { model, embed };
  return { embedder, embed };
}
const embeddedTexts = (embed: ReturnType<typeof fakeEmbedder>['embed']) => embed.mock.calls.flatMap((c) => c[0]);

describe('L1 · hash documents, detect new, changed and deleted', () => {
  it('sha256 and chunkText', () => {
    expect(sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(chunkText('abcdefghij', 4)).toEqual(['abcd', 'efgh', 'ij']);
    expect(chunkText('', 4)).toEqual([]);
    expect(() => chunkText('abc', 0)).toThrow(RangeError);
  });

  it('the first sync adds everything and stores chunks with ids, hashes and the model', async () => {
    const { embedder } = fakeEmbedder('v1');
    const ing = new Ingestor({ embedder, chunkSize: 4 });
    const report = await ing.sync([{ id: 'b', text: 'hello world' }, { id: 'a', text: 'hi' }]);
    expect(report).toMatchObject({ added: ['a', 'b'], changed: [], deleted: [], unchanged: [] });
    expect(ing.chunks().map((c) => c.id)).toEqual(['a#0', 'b#0', 'b#1', 'b#2']);
    expect(ing.chunks()[1]).toEqual({
      id: 'b#0', docId: 'b', text: 'hell', hash: sha256('hell'), vector: [1, 4, 104], model: 'v1',
    });
  });

  it('later syncs report added, changed, deleted and unchanged (sorted)', async () => {
    const { embedder } = fakeEmbedder('v1');
    const ing = new Ingestor({ embedder, chunkSize: 4 });
    await ing.sync([{ id: 'a', text: 'one' }, { id: 'b', text: 'two' }, { id: 'c', text: 'three' }]);
    const r = await ing.sync([{ id: 'd', text: 'four' }, { id: 'c', text: 'THREE' }, { id: 'a', text: 'one' }]);
    expect(r).toMatchObject({ added: ['d'], changed: ['c'], deleted: ['b'], unchanged: ['a'] });
  });

  it('diff reports without changing anything', async () => {
    const { embedder, embed } = fakeEmbedder('v1');
    const ing = new Ingestor({ embedder, chunkSize: 4 });
    await ing.sync([{ id: 'a', text: 'one' }]);
    const before = ing.chunks();
    expect(ing.diff([{ id: 'a', text: 'ONE' }])).toEqual({ added: [], changed: ['a'], deleted: [], unchanged: [] });
    expect(ing.diff([])).toEqual({ added: [], changed: [], deleted: ['a'], unchanged: [] });
    expect(ing.chunks()).toEqual(before);
    expect(embed).toHaveBeenCalledTimes(1);
  });

  it('rejects duplicate document ids', async () => {
    const ing = new Ingestor({ embedder: fakeEmbedder('v1').embedder });
    expect(() => ing.diff([{ id: 'a', text: 'x' }, { id: 'a', text: 'y' }])).toThrow(/duplicate/);
    await expect(ing.sync([{ id: 'a', text: 'x' }, { id: 'a', text: 'y' }])).rejects.toThrow(/duplicate/);
  });
});

describe('L2 · re-embed only changed chunks, delete stale ones', () => {
  it('unchanged documents are not re-embedded', async () => {
    const { embedder, embed } = fakeEmbedder('v1');
    const ing = new Ingestor({ embedder, chunkSize: 4 });
    await ing.sync([{ id: 'a', text: 'aaaa' }, { id: 'b', text: 'bbbb' }]);
    embed.mockClear();
    const r = await ing.sync([{ id: 'a', text: 'aaaa' }, { id: 'b', text: 'bbbb' }]);
    expect(embed).not.toHaveBeenCalled();
    expect(r).toMatchObject({ embeddedChunks: 0, reusedChunks: 0, deletedChunks: 0 });
  });

  it('a changed document re-embeds only the chunks whose text changed', async () => {
    const { embedder, embed } = fakeEmbedder('v1');
    const ing = new Ingestor({ embedder, chunkSize: 4 });
    await ing.sync([{ id: 'a', text: 'aaaabbbbcccc' }]);
    embed.mockClear();
    const r = await ing.sync([{ id: 'a', text: 'aaaaBBBBcccc' }]);
    expect(embeddedTexts(embed)).toEqual(['BBBB']);
    expect(r).toMatchObject({ changed: ['a'], embeddedChunks: 1, reusedChunks: 2, deletedChunks: 0 });
    expect(ing.chunks().map((c) => c.text)).toEqual(['aaaa', 'BBBB', 'cccc']);
  });

  it('shrinking or deleting documents removes their stale chunks', async () => {
    const { embedder } = fakeEmbedder('v1');
    const ing = new Ingestor({ embedder, chunkSize: 4 });
    await ing.sync([{ id: 'a', text: 'aaaabbbbcccc' }, { id: 'z', text: 'zzzzyyyy' }]);
    const r = await ing.sync([{ id: 'a', text: 'aaaa' }]);
    expect(r).toMatchObject({ changed: ['a'], deleted: ['z'], deletedChunks: 4 }); // a#1, a#2, z#0, z#1
    expect(ing.chunks().map((c) => c.id)).toEqual(['a#0']);
  });

  it('reuses vectors for identical text in other documents and embeds duplicates once', async () => {
    const { embedder, embed } = fakeEmbedder('v1');
    const ing = new Ingestor({ embedder, chunkSize: 4 });
    await ing.sync([{ id: 'a', text: 'same' }]);
    embed.mockClear();
    const r = await ing.sync([{ id: 'a', text: 'same' }, { id: 'b', text: 'same' }, { id: 'c', text: 'newsnews' }]);
    expect(embeddedTexts(embed)).toEqual(['news']);
    expect(r).toMatchObject({ embeddedChunks: 1, reusedChunks: 1 });
    expect(ing.chunks().find((c) => c.id === 'b#0')!.vector).toEqual(ing.chunks().find((c) => c.id === 'a#0')!.vector);
  });

  it('calls the embedder in batches of at most maxBatch', async () => {
    const { embedder, embed } = fakeEmbedder('v1');
    const ing = new Ingestor({ embedder, chunkSize: 1, maxBatch: 2 });
    await ing.sync([{ id: 'a', text: 'abcde' }]);
    expect(embed.mock.calls.map((c) => c[0].length)).toEqual([2, 2, 1]);
  });

  it('is atomic: if embedding fails, nothing changes', async () => {
    const { embedder, embed } = fakeEmbedder('v1');
    const ing = new Ingestor({ embedder, chunkSize: 4 });
    await ing.sync([{ id: 'a', text: 'aaaa' }, { id: 'b', text: 'bbbb' }]);
    const before = ing.chunks();
    embed.mockRejectedValueOnce(new Error('rate limited'));
    await expect(ing.sync([{ id: 'a', text: 'AAAA' }])).rejects.toThrow(/rate limited/);
    expect(ing.chunks()).toEqual(before);
    expect(ing.diff([{ id: 'a', text: 'AAAA' }])).toMatchObject({ changed: ['a'], deleted: ['b'] });
  });

  it('rejects an embedder that returns the wrong number of vectors', async () => {
    const ing = new Ingestor({ embedder: { model: 'v1', embed: async () => [] }, chunkSize: 4 });
    await expect(ing.sync([{ id: 'a', text: 'aaaa' }])).rejects.toThrow(/length/);
    expect(ing.chunks()).toEqual([]);
  });
});

describe('L3 · embedding model migration with a dual index', () => {
  async function setup() {
    const v1 = fakeEmbedder('v1');
    const v2 = fakeEmbedder('v2');
    const ing = new Ingestor({ embedder: v1.embedder, chunkSize: 4 });
    await ing.sync([{ id: 'a', text: 'aaaabbbb' }, { id: 'b', text: 'cccc' }]); // chunks a#0 a#1 b#0
    return { ing, v1, v2 };
  }

  it('validates starting and finishing a migration', async () => {
    const { ing, v1, v2 } = await setup();
    expect(ing.migrationStatus()).toBeNull();
    expect(() => ing.cutover()).toThrow(/no migration/);
    expect(() => ing.startMigration(v1.embedder)).toThrow(/same model/);
    ing.startMigration(v2.embedder);
    expect(() => ing.startMigration(fakeEmbedder('v3').embedder)).toThrow(/already/);
    expect(() => ing.cutover()).toThrow(/incomplete/);
  });

  it('migrateStep re-embeds in chunk-id order with the new model while reads stay on the old one', async () => {
    const { ing, v2 } = await setup();
    ing.startMigration(v2.embedder);
    expect(await ing.migrateStep(2)).toEqual({ migrated: 2, remaining: 1 });
    expect(embeddedTexts(v2.embed)).toEqual(['aaaa', 'bbbb']);
    expect(ing.migrationStatus()).toEqual({ from: 'v1', to: 'v2', migrated: 2, total: 3 });
    expect(ing.chunks().every((c) => c.model === 'v1')).toBe(true);
    expect(ing.activeModel).toBe('v1');
  });

  it('cutover swaps every vector to the new model at once', async () => {
    const { ing, v2 } = await setup();
    ing.startMigration(v2.embedder);
    await ing.migrateStep(10);
    expect(await ing.migrateStep(10)).toEqual({ migrated: 0, remaining: 0 });
    ing.cutover();
    expect(ing.activeModel).toBe('v2');
    expect(ing.migrationStatus()).toBeNull();
    expect(ing.chunks().map((c) => [c.model, c.vector[0]])).toEqual([['v2', 2], ['v2', 2], ['v2', 2]]);
  });

  it('syncs during a migration write to both indexes, so the migration never falls behind', async () => {
    const { ing, v1, v2 } = await setup();
    ing.startMigration(v2.embedder);
    await ing.migrateStep(10);
    v1.embed.mockClear();
    v2.embed.mockClear();
    await ing.sync([{ id: 'a', text: 'aaaaBBBB' }, { id: 'c', text: 'dddd' }]); // b deleted, a#1 changed, c new
    expect(embeddedTexts(v1.embed).sort()).toEqual(['BBBB', 'dddd']);
    expect(embeddedTexts(v2.embed).sort()).toEqual(['BBBB', 'dddd']);
    expect(ing.migrationStatus()).toEqual({ from: 'v1', to: 'v2', migrated: 3, total: 3 });
    ing.cutover();
    expect(ing.chunks().map((c) => `${c.id}:${c.model}`)).toEqual(['a#0:v2', 'a#1:v2', 'c#0:v2']);
  });

  it('after cutover, new syncs use the new model', async () => {
    const { ing, v1, v2 } = await setup();
    ing.startMigration(v2.embedder);
    await ing.migrateStep(10);
    ing.cutover();
    v1.embed.mockClear();
    await ing.sync([{ id: 'a', text: 'aaaabbbb' }, { id: 'b', text: 'cccc' }, { id: 'n', text: 'new!' }]);
    expect(v1.embed).not.toHaveBeenCalled();
    expect(ing.chunks().find((c) => c.id === 'n#0')!.model).toBe('v2');
  });
});
