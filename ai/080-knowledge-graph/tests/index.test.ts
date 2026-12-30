import { describe, it, expect, beforeEach } from 'vitest';
import { KnowledgeGraph } from '../src/index';

describe('L1 · add and query triples', () => {
  let g: KnowledgeGraph;
  beforeEach(() => {
    g = new KnowledgeGraph();
    g.add('Infosys', 'headquarteredIn', 'Bengaluru');
    g.add('Wipro', 'headquarteredIn', 'Bengaluru');
    g.add('Bengaluru', 'locatedIn', 'Karnataka');
    g.add('Infosys', 'foundedBy', 'Narayana Murthy');
  });

  it('adds triples once and reports whether they were new', () => {
    expect(g.size).toBe(4);
    expect(g.add('Infosys', 'headquarteredIn', 'Bengaluru')).toBe(false);
    expect(g.add('TCS', 'headquarteredIn', 'Mumbai')).toBe(true);
    expect(g.size).toBe(5);
    expect(g.has('TCS', 'headquarteredIn', 'Mumbai')).toBe(true);
    expect(g.has('TCS', 'headquarteredIn', 'Pune')).toBe(false);
  });

  it('queries with any combination of bound fields, sorted', () => {
    expect(g.query({ o: 'Bengaluru' })).toEqual([
      { s: 'Infosys', p: 'headquarteredIn', o: 'Bengaluru' },
      { s: 'Wipro', p: 'headquarteredIn', o: 'Bengaluru' },
    ]);
    expect(g.query({ s: 'Infosys' }).map((t) => t.p)).toEqual(['foundedBy', 'headquarteredIn']);
    expect(g.query({ p: 'locatedIn' })).toEqual([{ s: 'Bengaluru', p: 'locatedIn', o: 'Karnataka' }]);
    expect(g.query({ s: 'Wipro', p: 'headquarteredIn', o: 'Bengaluru' })).toHaveLength(1);
    expect(g.query({ p: 'headquarteredIn', o: 'Bengaluru' })).toHaveLength(2);
    expect(g.query()).toHaveLength(4);
  });

  it('unknown values give empty results, not errors', () => {
    expect(g.query({ s: 'Nobody' })).toEqual([]);
    expect(g.query({ s: 'Infosys', p: 'ceo' })).toEqual([]);
  });

  it('removes triples and keeps the indexes consistent', () => {
    expect(g.remove('Wipro', 'headquarteredIn', 'Bengaluru')).toBe(true);
    expect(g.remove('Wipro', 'headquarteredIn', 'Bengaluru')).toBe(false);
    expect(g.size).toBe(3);
    expect(g.query({ o: 'Bengaluru' }).map((t) => t.s)).toEqual(['Infosys']);
    expect(g.query({ p: 'headquarteredIn' })).toHaveLength(1);
  });

  it('rejects empty parts', () => {
    expect(() => g.add('', 'p', 'o')).toThrow(TypeError);
    expect(() => g.add('s', ' ', 'o')).toThrow(TypeError);
  });
});

describe('L2 · neighbours, 2-hop and path queries', () => {
  let g: KnowledgeGraph;
  beforeEach(() => {
    g = new KnowledgeGraph();
    g.add('Infosys', 'headquarteredIn', 'Bengaluru');
    g.add('Wipro', 'headquarteredIn', 'Bengaluru');
    g.add('Bengaluru', 'locatedIn', 'Karnataka');
    g.add('Karnataka', 'locatedIn', 'India');
    g.add('Infosys', 'listedOn', 'NSE');
    g.add('NSE', 'locatedIn', 'Mumbai');
    g.add('Mumbai', 'locatedIn', 'Maharashtra');
    g.add('Infosys', 'foundedIn', 'Pune');
    g.add('Pune', 'locatedIn', 'Maharashtra');
  });

  it('neighbors includes both directions', () => {
    expect(g.neighbors('Bengaluru')).toEqual(['Infosys', 'Karnataka', 'Wipro']);
    expect(g.neighbors('Nowhere')).toEqual([]);
  });

  it('twoHop answers "which state is Infosys headquartered in?"', () => {
    expect(g.twoHop('Infosys', 'headquarteredIn', 'locatedIn')).toEqual(['Karnataka']);
    expect(g.twoHop('Infosys', 'ceo', 'locatedIn')).toEqual([]);
  });

  it('twoHop dedupes results reached through different middles', () => {
    g.add('Infosys', 'hasOfficeIn', 'Mumbai');
    g.add('Infosys', 'hasOfficeIn', 'Pune');
    expect(g.twoHop('Infosys', 'hasOfficeIn', 'locatedIn')).toEqual(['Maharashtra']);
  });

  it('findPaths returns every simple path up to maxHops, shortest first', () => {
    const paths = g.findPaths('Infosys', 'Maharashtra', 2);
    expect(paths.map((p) => p.map((t) => t.o))).toEqual([['Pune', 'Maharashtra']]);
    const longer = g.findPaths('Infosys', 'Maharashtra', 3);
    expect(longer.map((p) => p.map((t) => t.o))).toEqual([
      ['Pune', 'Maharashtra'],
      ['NSE', 'Mumbai', 'Maharashtra'],
    ]);
    expect(longer[1]![0]).toEqual({ s: 'Infosys', p: 'listedOn', o: 'NSE' });
  });

  it('findPaths follows edge direction, avoids cycles and validates maxHops', () => {
    expect(g.findPaths('Karnataka', 'Infosys', 3)).toEqual([]);
    g.add('India', 'contains', 'Karnataka'); // creates a cycle
    expect(g.findPaths('Bengaluru', 'India', 3)).toHaveLength(1);
    expect(() => g.findPaths('a', 'b', 0)).toThrow(RangeError);
    expect(() => g.findPaths('a', 'b', 4)).toThrow(RangeError);
  });
});

describe('L3 · entity resolution and alias merging', () => {
  let g: KnowledgeGraph;
  beforeEach(() => {
    g = new KnowledgeGraph();
    g.add('Infosys', 'headquarteredIn', 'Bengaluru');
    g.add('Flipkart', 'headquarteredIn', 'Bangalore');
    g.add('Bangalore', 'locatedIn', 'Karnataka');
    g.add('Bengaluru', 'population', '13M');
  });

  it('merge rewrites triples onto the kept entity', () => {
    const moved = g.merge('Bengaluru', 'Bangalore');
    expect(moved).toBe(2);
    expect(g.query({ o: 'Bengaluru' }).map((t) => t.s)).toEqual(['Flipkart', 'Infosys']);
    expect(g.query({ s: 'Bengaluru' }).map((t) => t.p)).toEqual(['locatedIn', 'population']);
    expect(g.twoHop('Flipkart', 'headquarteredIn', 'locatedIn')).toEqual(['Karnataka']);
  });

  it('after a merge, the old name and its case variants resolve to the kept entity', () => {
    g.merge('Bengaluru', 'Bangalore');
    expect(g.resolve('Bangalore')).toBe('Bengaluru');
    expect(g.resolve('  BANGALORE ')).toBe('Bengaluru');
    expect(g.has('Flipkart', 'headquarteredIn', 'bangalore')).toBe(true);
    g.add('Swiggy', 'headquarteredIn', 'Bangalore');
    expect(g.query({ s: 'Swiggy' })).toEqual([{ s: 'Swiggy', p: 'headquarteredIn', o: 'Bengaluru' }]);
  });

  it('merges dedupe triples and drop self-loops', () => {
    g.add('Infosys', 'headquarteredIn', 'Bangalore'); // same fact, other name
    g.add('Bangalore', 'sameAs', 'Bengaluru');
    const before = g.size;
    g.merge('Bengaluru', 'Bangalore');
    expect(g.query({ s: 'Infosys' })).toHaveLength(1);
    expect(g.query({ p: 'sameAs' })).toEqual([]);
    expect(g.size).toBe(before - 2);
  });

  it('addAlias registers a name, and merges if the alias already has facts', () => {
    g.addAlias('Bengaluru City', 'Bengaluru');
    expect(g.resolve('bengaluru city')).toBe('Bengaluru');
    g.addAlias('Bangalore', 'Bengaluru');
    expect(g.query({ s: 'Bangalore' }).map((t) => t.o)).toEqual(['Karnataka', '13M']); // sorted by predicate
    expect(g.aliasesOf('Bengaluru')).toEqual(['Bangalore', 'Bengaluru City']);
  });

  it('alias chains resolve to the final entity', () => {
    g.merge('Bangalore', 'Bengaluru'); // Bengaluru -> Bangalore
    g.add('Bengaluru Urban', 'partOf', 'Karnataka');
    g.merge('Bengaluru Urban', 'Bangalore'); // Bangalore -> Bengaluru Urban
    expect(g.resolve('Bengaluru')).toBe('Bengaluru Urban');
    expect(g.query({ o: 'Bengaluru Urban' }).map((t) => t.s)).toEqual(['Flipkart', 'Infosys']);
    expect(g.merge('Bengaluru', 'bangalore')).toBe(0); // already the same entity
  });

  it('refuses an alias that already points somewhere else', () => {
    g.addAlias('BLR', 'Bengaluru');
    expect(() => g.addAlias('blr', 'Karnataka')).toThrow(/conflict/);
  });
});
