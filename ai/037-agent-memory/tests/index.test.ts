import { describe, it, expect, vi, beforeEach } from 'vitest';
import { AgentMemory, cosine, redactPII } from '../src/index';

// A fake embedder: one dimension per keyword, value = how often it appears.
const VOCAB = ['coffee', 'tea', 'python', 'typescript', 'dog', 'cat', 'delhi', 'pune', 'likes'];
const embed = async (text: string): Promise<number[]> => {
  const words = text.toLowerCase().split(/[^a-z]+/);
  return VOCAB.map((v) => words.filter((w) => w === v).length);
};

let clock = 0;
const now = () => clock;
beforeEach(() => { clock = 0; });

describe('L1 · store and recall top-k', () => {
  it('cosine handles identical, orthogonal and zero vectors', () => {
    expect(cosine([1, 2], [2, 4])).toBeCloseTo(1);
    expect(cosine([1, 0], [0, 1])).toBe(0);
    expect(cosine([0, 0], [1, 1])).toBe(0);
    expect(() => cosine([1], [1, 2])).toThrow(RangeError);
  });

  it('remember assigns ids m1, m2, ... and recall ranks by similarity', async () => {
    const m = new AgentMemory({ embed, now });
    expect(await m.remember('User likes python')).toEqual({ id: 'm1', merged: false });
    expect(await m.remember('User has a dog')).toEqual({ id: 'm2', merged: false });
    await m.remember('User drinks tea');
    const res = await m.recall('which pet? a dog', 2);
    expect(res[0]!.id).toBe('m2');
    expect(res[0]!.score).toBeCloseTo(1);
    expect(res).toHaveLength(2);
    expect(m.size()).toBe(3);
  });

  it('equal scores keep insertion order', async () => {
    const m = new AgentMemory({ embed, now });
    await m.remember('coffee and python');
    await m.remember('coffee and typescript');
    const res = await m.recall('coffee', 5);
    expect(res.map((r) => r.id)).toEqual(['m1', 'm2']);
  });

  it('k <= 0 or an empty store returns []', async () => {
    const m = new AgentMemory({ embed, now });
    expect(await m.recall('coffee', 3)).toEqual([]);
    await m.remember('coffee');
    expect(await m.recall('coffee', 0)).toEqual([]);
  });

  it('rejects empty facts', async () => {
    const m = new AgentMemory({ embed, now });
    await expect(m.remember('   ')).rejects.toThrow(TypeError);
  });
});

describe('L2 · dedupe, merge, recency decay', () => {
  it('a near-duplicate merges into the existing fact and the newer text wins', async () => {
    const m = new AgentMemory({ embed, now });
    await m.remember('User lives in delhi');
    clock = 500;
    const r = await m.remember('Actually user moved, lives in DELHI now');
    expect(r).toEqual({ id: 'm1', merged: true });
    expect(m.size()).toBe(1);
    const f = m.get('m1')!;
    expect(f.text).toBe('Actually user moved, lives in DELHI now');
    expect(f.createdAt).toBe(0);
    expect(f.updatedAt).toBe(500);
  });

  it('facts below the threshold are stored separately', async () => {
    const m = new AgentMemory({ embed, now });
    await m.remember('likes coffee');
    const r = await m.remember('likes tea'); // similarity 0.5
    expect(r.merged).toBe(false);
    expect(m.size()).toBe(2);
  });

  it('the threshold is configurable', async () => {
    const m = new AgentMemory({ embed, now, dedupeThreshold: 0.5 });
    await m.remember('likes coffee');
    expect((await m.remember('likes tea')).merged).toBe(true);
  });

  it('recency decay lets a newer, less similar fact win', async () => {
    const plain = new AgentMemory({ embed, now });
    const decayed = new AgentMemory({ embed, now, halfLifeMs: 1000 });
    for (const m of [plain, decayed]) {
      clock = 0;
      await m.remember('coffee');
      clock = 2000;
      await m.remember('coffee tea');
    }
    expect((await plain.recall('coffee', 1))[0]!.id).toBe('m1');
    const top = await decayed.recall('coffee', 2);
    expect(top[0]!.id).toBe('m2');
    expect(top[1]!.score).toBeCloseTo(0.25); // 1.0 x 0.5^(2000/1000)
  });
});

describe('L3 · forget, expire, PII-safe', () => {
  it('forget removes a fact', async () => {
    const m = new AgentMemory({ embed, now });
    await m.remember('coffee');
    expect(m.forget('m1')).toBe(true);
    expect(m.forget('m1')).toBe(false);
    expect(await m.recall('coffee', 3)).toEqual([]);
  });

  it('expired facts are hidden at once and removed by sweep', async () => {
    const m = new AgentMemory({ embed, now });
    await m.remember('coffee', { ttlMs: 1000 });
    await m.remember('python');
    clock = 999;
    expect(m.size()).toBe(2);
    clock = 1000;
    expect(m.size()).toBe(1);
    expect(m.get('m1')).toBeUndefined();
    expect((await m.recall('coffee', 5)).map((r) => r.id)).toEqual(['m2']);
    expect(m.sweep()).toBe(1);
    expect(m.sweep()).toBe(0);
  });

  it('a new fact never merges into an expired one', async () => {
    const m = new AgentMemory({ embed, now });
    await m.remember('coffee', { ttlMs: 100 });
    clock = 200;
    expect(await m.remember('coffee')).toEqual({ id: 'm2', merged: false });
  });

  it('redactPII masks emails and long phone numbers but not short numbers', () => {
    expect(redactPII('mail a.b+x@corp.co.in or call +91 98765 43210')).toBe('mail [EMAIL] or call [PHONE]');
    expect(redactPII('I am 25 and have 2 cats')).toBe('I am 25 and have 2 cats');
  });

  it('PII is removed before the embedder sees it and before storage', async () => {
    const spy = vi.fn(embed);
    const m = new AgentMemory({ embed: spy, now });
    const { id } = await m.remember('User email is raj@example.com, likes coffee');
    expect(spy).toHaveBeenCalledWith('User email is [EMAIL], likes coffee');
    expect(m.get(id)!.text).not.toContain('raj@example.com');
  });

  it('a custom redactor can be injected', async () => {
    const m = new AgentMemory({ embed, now, redact: (t) => t.replace(/secret/g, '***') });
    const { id } = await m.remember('my secret: likes tea');
    expect(m.get(id)!.text).toBe('my ***: likes tea');
  });
});
