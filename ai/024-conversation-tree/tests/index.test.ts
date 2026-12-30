import { describe, it, expect, beforeEach } from 'vitest';
import { ConversationTree, type ChatNode } from '../src/index';

const contents = (nodes: ChatNode[]) => nodes.map((n) => n.content);

describe('L1 · tree with parent ids', () => {
  it('uses the injected id generator and clock', () => {
    let i = 0;
    const t = new ConversationTree({ idGen: () => `id${++i}`, now: () => 1000 });
    const a = t.add(null, 'user', 'hi');
    expect(a).toEqual({ id: 'id1', parentId: null, role: 'user', content: 'hi', createdAt: 1000 });
    expect(t.get('id1')).toEqual(a);
    expect(t.get('nope')).toBeUndefined();
  });

  it('pathTo returns root-to-node order', () => {
    const t = new ConversationTree();
    const a = t.add(null, 'user', 'q1');
    const b = t.add(a.id, 'assistant', 'a1');
    const c = t.add(b.id, 'user', 'q2');
    expect(contents(t.pathTo(c.id))).toEqual(['q1', 'a1', 'q2']);
    expect(contents(t.pathTo(a.id))).toEqual(['q1']);
  });

  it('children are listed in creation order; null lists roots', () => {
    const t = new ConversationTree();
    const a = t.add(null, 'user', 'q');
    t.add(a.id, 'assistant', 'x');
    t.add(a.id, 'assistant', 'y');
    expect(contents(t.children(a.id))).toEqual(['x', 'y']);
    expect(contents(t.children(null))).toEqual(['q']);
  });

  it('rejects unknown parents and ids', () => {
    const t = new ConversationTree();
    expect(() => t.add('ghost', 'user', 'x')).toThrow(/unknown/);
    expect(() => t.pathTo('ghost')).toThrow(/unknown/);
    expect(() => t.children('ghost')).toThrow(/unknown/);
  });

  it('rejects an id generator that repeats', () => {
    const t = new ConversationTree({ idGen: () => 'same' });
    t.add(null, 'user', 'a');
    expect(() => t.add(null, 'user', 'b')).toThrow(/duplicate/);
  });

  it('nodes are frozen', () => {
    const t = new ConversationTree();
    const a = t.add(null, 'user', 'x');
    expect(Object.isFrozen(a)).toBe(true);
  });
});

describe('L2 · edits create branches', () => {
  let t: ConversationTree;
  let q1: ChatNode, a1: ChatNode, q2: ChatNode, a2: ChatNode;
  beforeEach(() => {
    t = new ConversationTree();
    q1 = t.add(null, 'user', 'q1');
    a1 = t.add(q1.id, 'assistant', 'a1');
    q2 = t.add(a1.id, 'user', 'q2');
    a2 = t.add(q2.id, 'assistant', 'a2');
  });

  it('activePath follows the latest messages', () => {
    expect(contents(t.activePath())).toEqual(['q1', 'a1', 'q2', 'a2']);
    expect(new ConversationTree().activePath()).toEqual([]);
  });

  it('edit adds a sibling and makes it active, keeping the old branch', () => {
    const q2b = t.edit(q2.id, 'q2 edited');
    expect(q2b.parentId).toBe(a1.id);
    expect(q2b.role).toBe('user');
    expect(contents(t.activePath())).toEqual(['q1', 'a1', 'q2 edited']);
    expect(t.get(a2.id)).toBeDefined();
    expect(t.siblingInfo(q2b.id)).toEqual({ index: 2, total: 2 });
    expect(t.siblingInfo(q2.id)).toEqual({ index: 1, total: 2 });
  });

  it('switchTo brings back an old branch with its own continuation', () => {
    t.edit(q2.id, 'q2 edited');
    t.switchTo(q2.id);
    expect(contents(t.activePath())).toEqual(['q1', 'a1', 'q2', 'a2']);
  });

  it('switchTo a deep node activates all its ancestors', () => {
    const q2b = t.edit(q2.id, 'q2b');
    const a2b = t.add(q2b.id, 'assistant', 'a2b');
    t.switchTo(a2.id); // old branch
    t.switchTo(a2b.id); // jump straight to a leaf in the other branch
    expect(contents(t.activePath())).toEqual(['q1', 'a1', 'q2b', 'a2b']);
  });

  it('editing the root creates a second root', () => {
    t.edit(q1.id, 'q1 v2');
    expect(contents(t.children(null))).toEqual(['q1', 'q1 v2']);
    expect(contents(t.activePath())).toEqual(['q1 v2']);
    expect(() => t.edit('ghost', 'x')).toThrow(/unknown/);
  });
});

describe('L3 · export, prune, stats', () => {
  let t: ConversationTree;
  let q1: ChatNode, a1: ChatNode, a1b: ChatNode;
  beforeEach(() => {
    t = new ConversationTree();
    q1 = t.add(null, 'user', 'q1');
    a1 = t.add(q1.id, 'assistant', 'a1');
    t.add(a1.id, 'user', 'follow-up');
    a1b = t.edit(a1.id, 'a1 regenerated');
  });

  it('exportThread gives plain role/content messages for the active path or a given leaf', () => {
    expect(t.exportThread()).toEqual([
      { role: 'user', content: 'q1' },
      { role: 'assistant', content: 'a1 regenerated' },
    ]);
    expect(t.exportThread(a1.id).map((m) => m.content)).toEqual(['q1', 'a1']);
  });

  it('prune removes the whole subtree and returns the count', () => {
    expect(t.prune(a1.id)).toBe(2);
    expect(t.get(a1.id)).toBeUndefined();
    expect(contents(t.children(q1.id))).toEqual(['a1 regenerated']);
    expect(t.siblingInfo(a1b.id)).toEqual({ index: 1, total: 1 });
  });

  it('pruning the active branch falls back to the latest remaining sibling', () => {
    t.prune(a1b.id);
    expect(contents(t.activePath())).toEqual(['q1', 'a1', 'follow-up']);
    t.prune(q1.id);
    expect(t.activePath()).toEqual([]);
    expect(t.stats()).toEqual({ nodes: 0, leaves: 0, branchPoints: 0, maxDepth: 0 });
  });

  it('stats counts nodes, leaves, branch points and depth', () => {
    expect(t.stats()).toEqual({ nodes: 4, leaves: 2, branchPoints: 1, maxDepth: 3 });
  });

  it('prune of an unknown id throws', () => {
    expect(() => t.prune('ghost')).toThrow(/unknown/);
  });
});
