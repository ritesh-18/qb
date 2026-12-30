import { describe, it, expect, beforeEach } from 'vitest';
import { BPETokenizer, type Message } from '../src/index';

const bytes = (s: string) => Array.from(new TextEncoder().encode(s));

describe('L1 · encode, decode, count', () => {
  it('with no merges, tokens are UTF-8 bytes', () => {
    const t = new BPETokenizer([]);
    expect(t.encode('hi')).toEqual([104, 105]);
    expect(t.encode('')).toEqual([]);
    expect(t.encode('é')).toEqual([195, 169]); // two bytes in UTF-8
  });

  it('applies a merge everywhere it occurs', () => {
    const t = new BPETokenizer([[104, 101]]); // 'h','e' -> 256
    expect(t.encode('hehe')).toEqual([256, 256]);
    expect(t.count('hehe')).toBe(2);
  });

  it('merges can build on earlier merges', () => {
    // 256 = 'a'+'b', 257 = 256+'c'
    const t = new BPETokenizer([[97, 98], [256, 99]]);
    expect(t.encode('abcab')).toEqual([257, 256]);
  });

  it('applies merges by rank, not left to right', () => {
    // rank 0 merges 'b'+'c'; rank 1 merges 'a'+'b'. For "abc", rank 0 wins.
    const t = new BPETokenizer([[98, 99], [97, 98]]);
    expect(t.encode('abc')).toEqual([97, 256]);
  });

  it('decode is the exact inverse of encode, including emoji and Hindi', () => {
    const t = BPETokenizer.train('नमस्ते दुनिया 👋 hello hello', 300);
    for (const s of ['', 'hello', 'नमस्ते', '👋👋 ok', 'mixed नमस्ते 👋 text']) {
      expect(t.decode(t.encode(s))).toBe(s);
    }
  });

  it('decode rejects unknown ids', () => {
    expect(() => new BPETokenizer([]).decode([999])).toThrow(RangeError);
  });
});

describe('L2 · training', () => {
  it('learns the most frequent pair first', () => {
    const t = BPETokenizer.train('aaab', 257);
    expect(t.merges).toEqual([[97, 97]]);
    expect(t.vocabSize).toBe(257);
  });

  it('breaks ties by first occurrence', () => {
    // 'ab' and 'cd' both occur twice; 'ab' appears first.
    const t = BPETokenizer.train('abcdabcd', 257);
    expect(t.merges[0]).toEqual([97, 98]);
  });

  it('stops when no pair occurs twice', () => {
    const t = BPETokenizer.train('abcdef', 1000);
    expect(t.merges).toEqual([]);
    expect(t.vocabSize).toBe(256);
  });

  it('compresses text it was trained on', () => {
    const corpus = 'the cat sat on the mat. the cat ate the rat. '.repeat(20);
    const t = BPETokenizer.train(corpus, 320);
    expect(t.count('the cat sat on the mat.')).toBeLessThan(bytes('the cat sat on the mat.').length / 2);
  });

  it('training is deterministic', () => {
    const a = BPETokenizer.train('banana bandana banana', 270);
    const b = BPETokenizer.train('banana bandana banana', 270);
    expect(a.merges).toEqual(b.merges);
  });

  it('rejects vocabSize below 256', () => {
    expect(() => BPETokenizer.train('abc', 100)).toThrow(RangeError);
  });
});

describe('L3 · chats and budgets', () => {
  let t: BPETokenizer;
  beforeEach(() => { t = new BPETokenizer([]); }); // 1 token per byte: easy to reason about
  const msg = (role: Message['role'], content: string): Message => ({ role, content });

  it('countMessages adds 4 per message and 3 for the reply', () => {
    expect(t.countMessages([msg('user', 'hi')])).toBe(2 + 4 + 3);
    expect(t.countMessages([])).toBe(3);
  });

  it('fitToBudget drops the oldest non-system messages first', () => {
    const chat = [msg('system', 'S'), msg('user', 'aaaa'), msg('assistant', 'bbbb'), msg('user', 'cc')];
    // costs: S=5, aaaa=8, bbbb=8, cc=6, primer=3
    expect(t.fitToBudget(chat, 100)).toEqual(chat);
    expect(t.fitToBudget(chat, 3 + 5 + 8 + 6)).toEqual([chat[0], chat[2], chat[3]]);
    expect(t.fitToBudget(chat, 3 + 5 + 6)).toEqual([chat[0], chat[3]]);
  });

  it('keeps every system message, even ones in the middle', () => {
    const chat = [msg('user', 'old'), msg('system', 'rules'), msg('user', 'new')];
    const fitted = t.fitToBudget(chat, 3 + 9 + 7);
    expect(fitted).toEqual([chat[1], chat[2]]);
  });

  it('throws when even system + last cannot fit', () => {
    const chat = [msg('system', 'long system prompt'), msg('user', 'question')];
    expect(() => t.fitToBudget(chat, 10)).toThrow(/budget/);
  });

  it('caches counts by content', () => {
    const c = new BPETokenizer([]);
    c.count('same');
    c.count('same');
    c.count('other');
    expect(c.cacheStats()).toEqual({ hits: 1, misses: 2 });
  });
});
