export type Role = 'system' | 'user' | 'assistant';
export type ChatNode = {
  readonly id: string;
  readonly parentId: string | null;
  readonly role: Role;
  readonly content: string;
  readonly createdAt: number;
};
export type TreeOptions = { idGen?: () => string; now?: () => number };
export type TreeStats = { nodes: number; leaves: number; branchPoints: number; maxDepth: number };

const ROOT = '\u0000root'; // key for "no parent"; cannot clash with a normal id

export class ConversationTree {
  private readonly nodes = new Map<string, ChatNode>();
  private readonly kids = new Map<string, string[]>(); // parent key -> child ids, creation order
  private readonly active = new Map<string, string>(); // parent key -> active child id
  private readonly idGen: () => string;
  private readonly now: () => number;

  constructor(opts: TreeOptions = {}) {
    let n = 0;
    this.idGen = opts.idGen ?? (() => `n${++n}`);
    this.now = opts.now ?? Date.now;
  }

  private key(parentId: string | null): string {
    return parentId ?? ROOT;
  }

  private must(id: string): ChatNode {
    const node = this.nodes.get(id);
    if (!node) throw new Error(`unknown message id: ${id}`);
    return node;
  }

  // ---------- L1 ----------

  add(parentId: string | null, role: Role, content: string): ChatNode {
    if (parentId !== null) this.must(parentId);
    const id = this.idGen();
    if (this.nodes.has(id)) throw new Error(`duplicate id: ${id}`);
    const node: ChatNode = Object.freeze({ id, parentId, role, content, createdAt: this.now() });
    this.nodes.set(id, node);
    const k = this.key(parentId);
    const list = this.kids.get(k) ?? [];
    list.push(id);
    this.kids.set(k, list);
    this.active.set(k, id); // a new reply becomes the visible one
    return node;
  }

  get(id: string): ChatNode | undefined {
    return this.nodes.get(id);
  }

  children(id: string | null): ChatNode[] {
    if (id !== null) this.must(id);
    return (this.kids.get(this.key(id)) ?? []).map((c) => this.nodes.get(c)!);
  }

  pathTo(id: string): ChatNode[] {
    const path: ChatNode[] = [];
    let cur: ChatNode | undefined = this.must(id);
    while (cur) {
      path.push(cur);
      cur = cur.parentId === null ? undefined : this.nodes.get(cur.parentId);
    }
    return path.reverse();
  }

  // ---------- L2 ----------

  /** Editing never overwrites: it adds a sibling with the new content and makes it active. */
  edit(id: string, content: string): ChatNode {
    const old = this.must(id);
    return this.add(old.parentId, old.role, content);
  }

  /** Make `id` visible: it and all its ancestors become the active choice at their level. */
  switchTo(id: string): void {
    for (const node of this.pathTo(id)) this.active.set(this.key(node.parentId), node.id);
  }

  activePath(): ChatNode[] {
    const path: ChatNode[] = [];
    let next = this.active.get(ROOT);
    while (next !== undefined) {
      const node = this.nodes.get(next)!;
      path.push(node);
      next = this.active.get(node.id);
    }
    return path;
  }

  /** 1-based position among siblings, like ChatGPT's "< 2 / 3 >". */
  siblingInfo(id: string): { index: number; total: number } {
    const node = this.must(id);
    const list = this.kids.get(this.key(node.parentId))!;
    return { index: list.indexOf(id) + 1, total: list.length };
  }

  // ---------- L3 ----------

  exportThread(leafId?: string): Array<{ role: Role; content: string }> {
    const path = leafId === undefined ? this.activePath() : this.pathTo(leafId);
    return path.map(({ role, content }) => ({ role, content }));
  }

  /** Remove a node and its whole subtree. Returns how many nodes were removed. */
  prune(id: string): number {
    const node = this.must(id);
    let removed = 0;
    const stack = [id];
    while (stack.length) {
      const cur = stack.pop()!;
      stack.push(...(this.kids.get(cur) ?? []));
      this.kids.delete(cur);
      this.active.delete(cur);
      this.nodes.delete(cur);
      removed++;
    }
    const k = this.key(node.parentId);
    const siblings = (this.kids.get(k) ?? []).filter((c) => c !== id);
    if (siblings.length) this.kids.set(k, siblings);
    else this.kids.delete(k);
    if (this.active.get(k) === id) {
      // Fall back to the most recent remaining sibling.
      if (siblings.length) this.active.set(k, siblings[siblings.length - 1]!);
      else this.active.delete(k);
    }
    return removed;
  }

  stats(): TreeStats {
    let leaves = 0, branchPoints = 0, maxDepth = 0;
    const stack: Array<[string, number]> = (this.kids.get(ROOT) ?? []).map((id) => [id, 1]);
    while (stack.length) {
      const [id, depth] = stack.pop()!;
      maxDepth = Math.max(maxDepth, depth);
      const kids = this.kids.get(id) ?? [];
      if (kids.length === 0) leaves++;
      if (kids.length > 1) branchPoints++;
      for (const c of kids) stack.push([c, depth + 1]);
    }
    return { nodes: this.nodes.size, leaves, branchPoints, maxDepth };
  }
}
