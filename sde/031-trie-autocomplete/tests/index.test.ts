import { describe, it, expect } from 'vitest';
import { Autocomplete } from '../src/index';

const LATIN = ['romane', 'romanus', 'romulus', 'rubens', 'ruber', 'rubicon', 'rubicundus'];

function fruitShop() {
  const ac = new Autocomplete();
  ac.insert('apple', 5);
  ac.insert('apply', 3);
  ac.insert('ample', 2);
  ac.insert('maple', 4);
  ac.insert('banana', 1);
  return ac;
}

describe('L1 · insert and prefix search', () => {
  it('inserts words and reports membership', () => {
    const ac = new Autocomplete();
    ac.insert('car');
    ac.insert('card');
    ac.insert('care');
    expect(ac.has('car')).toBe(true);
    expect(ac.has('card')).toBe(true);
    expect(ac.has('ca')).toBe(false); // a prefix is not a word
    expect(ac.has('cards')).toBe(false);
    expect(ac.size).toBe(3);
  });

  it('inserting a word twice does not grow size', () => {
    const ac = new Autocomplete();
    ac.insert('hello');
    ac.insert('hello');
    expect(ac.size).toBe(1);
  });

  it('startsWith returns matching words in alphabetical order', () => {
    const ac = new Autocomplete();
    for (const w of ['care', 'car', 'cat', 'card', 'dog']) ac.insert(w);
    expect(ac.startsWith('car')).toEqual(['car', 'card', 'care']);
    expect(ac.startsWith('ca')).toEqual(['car', 'card', 'care', 'cat']);
    expect(ac.startsWith('x')).toEqual([]);
    expect(ac.startsWith('cart')).toEqual([]);
  });

  it('an empty prefix returns every word; a prefix can end mid-edge', () => {
    const ac = new Autocomplete();
    for (const w of LATIN) ac.insert(w);
    expect(ac.startsWith('')).toEqual([...LATIN].sort());
    expect(ac.startsWith('rubi')).toEqual(['rubicon', 'rubicundus']);
    expect(ac.startsWith('romanu')).toEqual(['romanus']);
    expect(ac.startsWith('roma')).toEqual(['romane', 'romanus']);
  });

  it('rejects empty words', () => {
    const ac = new Autocomplete();
    expect(() => ac.insert('')).toThrow(RangeError);
  });
});

describe('L2 · top-k by frequency', () => {
  it('tracks frequency, adding the weight on every insert', () => {
    const ac = new Autocomplete();
    ac.insert('pizza');
    ac.insert('pizza');
    ac.insert('pizza', 5);
    expect(ac.frequency('pizza')).toBe(7);
    expect(ac.frequency('pasta')).toBe(0);
    expect(ac.frequency('pizz')).toBe(0);
  });

  it('suggest returns the k most frequent words for a prefix', () => {
    const ac = new Autocomplete();
    ac.insert('java', 10);
    ac.insert('javascript', 50);
    ac.insert('jaipur', 20);
    ac.insert('jam', 5);
    ac.insert('kotlin', 99);
    expect(ac.suggest('ja', 2)).toEqual(['javascript', 'jaipur']);
    expect(ac.suggest('jav', 5)).toEqual(['javascript', 'java']);
  });

  it('breaks frequency ties alphabetically', () => {
    const ac = new Autocomplete();
    for (const w of ['beta', 'alpha', 'gamma']) ac.insert(w, 3);
    ac.insert('delta', 1);
    expect(ac.suggest('', 4)).toEqual(['alpha', 'beta', 'gamma', 'delta']);
  });

  it('handles k = 0, k larger than the matches, and invalid k', () => {
    const ac = fruitShop();
    expect(ac.suggest('ap', 0)).toEqual([]);
    expect(ac.suggest('ap', 100)).toEqual(['apple', 'apply']);
    expect(ac.suggest('zzz', 3)).toEqual([]);
    expect(() => ac.suggest('ap', -1)).toThrow(RangeError);
  });

  it('rejects non-positive weights', () => {
    const ac = new Autocomplete();
    expect(() => ac.insert('x', 0)).toThrow(RangeError);
    expect(() => ac.insert('x', -2)).toThrow(RangeError);
  });
});

describe('L3 · delete, compressed nodes, fuzzy prefix', () => {
  it('stores the classic radix-tree example in 13 nodes', () => {
    const ac = new Autocomplete();
    for (const w of LATIN) ac.insert(w);
    // r → om → (an → (e, us), ulus), ub → (e → (ns, r), ic → (on, undus))
    expect(ac.nodeCount()).toBe(13);
    const small = new Autocomplete();
    small.insert('test');
    small.insert('team');
    expect(small.nodeCount()).toBe(3); // te → st, am
  });

  it('delete removes a word and re-compresses the tree', () => {
    const ac = new Autocomplete();
    for (const w of LATIN) ac.insert(w);
    expect(ac.delete('romanus')).toBe(true);
    expect(ac.has('romanus')).toBe(false);
    expect(ac.has('romane')).toBe(true);
    expect(ac.size).toBe(6);
    expect(ac.nodeCount()).toBe(11); // "an" + "e" merge into "ane"
    expect(ac.startsWith('rom')).toEqual(['romane', 'romulus']);
  });

  it('deleting a word that prefixes others keeps the others', () => {
    const ac = new Autocomplete();
    ac.insert('car', 9);
    ac.insert('card', 1);
    expect(ac.delete('car')).toBe(true);
    expect(ac.delete('car')).toBe(false);
    expect(ac.delete('ca')).toBe(false);
    expect(ac.startsWith('ca')).toEqual(['card']);
    expect(ac.suggest('c', 5)).toEqual(['card']);
    expect(ac.frequency('car')).toBe(0);
    expect(ac.nodeCount()).toBe(1);
  });

  it('deleting everything leaves an empty tree', () => {
    const ac = new Autocomplete();
    for (const w of LATIN) ac.insert(w);
    for (const w of LATIN) expect(ac.delete(w)).toBe(true);
    expect(ac.size).toBe(0);
    expect(ac.nodeCount()).toBe(0);
    expect(ac.startsWith('')).toEqual([]);
  });

  it('fuzzySuggest finds words whose prefix is one edit away', () => {
    const ac = fruitShop();
    expect(ac.fuzzySuggest('appl', 10)).toEqual(['apple', 'apply', 'ample']); // ample: 1 substitution
    expect(ac.fuzzySuggest('aple', 10)).toEqual(['apple', 'maple', 'ample']); // all one edit away
    expect(ac.fuzzySuggest('bnana', 10)).toEqual(['banana']); // missing letter
    expect(ac.fuzzySuggest('xyz', 10)).toEqual([]);
  });

  it('fuzzySuggest ranks exact prefix matches before one-edit matches', () => {
    const ac = fruitShop();
    // 'ample' matches exactly (freq 2); 'apple' and 'apply' are one edit away (freq 5 and 3)
    expect(ac.fuzzySuggest('ampl', 2)).toEqual(['ample', 'apple']);
    expect(ac.fuzzySuggest('ampl', 0)).toEqual([]);
  });
});
