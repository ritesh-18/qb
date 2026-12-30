# 024 · Conversation Branching: Solution and analysis

## Why interviewers ask this

- **It is a real product feature.** ChatGPT, Claude and most serious chat apps let you edit an earlier message or regenerate a reply, then flip between versions with "< 1 / 2 >". Under the hood each message has a `parent_id`, and the chat is a tree. OpenAI's exported conversation JSON shows exactly this: a `mapping` of nodes with `parent` and `children`, plus a `current_node`.
- **It's a clean LLD problem.** You need to choose the data structures (maps of nodes, child lists, an "active child" pointer), keep them consistent under edits and deletes, and expose a small API that a UI and an LLM call can both use.
- **It catches people who mutate data.** Editing in place destroys history and breaks anything that referenced the old message (feedback ratings, evaluation logs, shared links).

**What they expect from a 2-year AI engineer:** a tree with O(1) lookups by id (L1), edits as new siblings plus an active-branch pointer (L2), and a prune that keeps everything consistent, with sensible behaviour when the visible branch is deleted (L3). You should be able to sketch the database table for it too.

## The key idea

Store three maps:

```
nodes:  id -> node                     (the data, never mutated)
kids:   parentId -> [childId, ...]     (creation order)
active: parentId -> childId            (which branch the user sees)
```

The visible conversation is not stored anywhere. It is **derived** by starting at the active root and following `active` pointers:

```
            q1
            |
            a1
          /    \
       q2       q2' (edit)        active[a1] = q2'
       |         |
       a2       a2'
activePath() = q1, a1, q2', a2'
switchTo(a2) sets active[q2's parent] = q2 (and ancestors) -> q1, a1, q2, a2
```

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | Nodes, parents, path | `Map` for nodes and child lists; frozen nodes; injected id and clock. |
| L2 | Edit, switch, active path | Edit = new sibling. Store one active child per parent; derive the path. |
| L3 | Export, prune, stats | Iterative subtree delete; repair the active pointer; one traversal for stats. |

**Edit is append-only.** The edit creates a sibling and leaves the original alone. Nothing is lost, the user can switch back, and anything that points at an old message id still works. Regenerating an assistant reply is the same operation with a new assistant node.

**Active pointer per parent, not one global "current leaf".** Storing only the current leaf (like OpenAI's `current_node`) also works, but then switching to an old branch needs to pick a leaf under it, and you need a rule for which one. Per-parent pointers remember what the user last saw *on each branch*, which is what users expect when they flip back and forth.

**`switchTo` updates ancestors.** If you only update the node's own parent, a jump to a leaf deep in another branch does nothing visible, because a higher level still points elsewhere.

**Prune repairs pointers.** After deleting the active child, pick a fallback. The most recent remaining sibling is a predictable choice. Clean up all three maps, or you leak memory and leave dangling ids.

**Root edits.** Editing the very first message creates a second root. The tree supports multiple roots by treating "no parent" as a special key (`ROOT`). The solution uses a string with a NUL character so it can't clash with a real id.

## Solution

Full code: [`solution/index.ts`](./solution/index.ts). The heart of it:

```ts
add(parentId: string | null, role: Role, content: string): ChatNode {
  if (parentId !== null) this.must(parentId);
  const id = this.idGen();
  if (this.nodes.has(id)) throw new Error(`duplicate id: ${id}`);
  const node = Object.freeze({ id, parentId, role, content, createdAt: this.now() });
  this.nodes.set(id, node);
  const k = this.key(parentId);
  this.kids.set(k, [...(this.kids.get(k) ?? []), id]);
  this.active.set(k, id); // a new reply becomes the visible one
  return node;
}

edit(id: string, content: string): ChatNode {
  const old = this.must(id);
  return this.add(old.parentId, old.role, content);
}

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
```

`prune` walks the subtree with an explicit stack (no recursion, so a 10,000-message thread can't overflow the call stack), deletes from all three maps, then fixes the parent's child list and active pointer.

## Complexity

With `n` nodes, depth `d`, and `s` siblings:

- **add / get:** O(1) (the child list append is amortized O(1)).
- **edit:** O(1). **siblingInfo:** O(s).
- **pathTo / switchTo / activePath / exportThread:** O(d).
- **prune:** O(size of subtree + s).
- **stats:** O(n).
- **Space:** O(n).

## Common mistakes

1. Editing a node in place, which destroys the original and everything that depended on it.
2. Deleting the child nodes on edit ("the old continuation is now wrong"). Users expect to flip back and see it.
3. Storing the visible path as an array and trying to keep it in sync. Derive it from pointers instead.
4. `switchTo` that only sets the node's own parent pointer, so deep jumps do nothing.
5. Recursive prune or depth calculation that overflows the stack on very long chats.
6. Pruning without fixing `active`, so `activePath()` follows a deleted id and crashes.
7. Using `Date.now()` and random ids directly, which makes tests flaky. Inject them.

## The tests, and what they prove

| Test | Why |
| --- | --- |
| injected id generator and clock | Determinism and the exact node shape. |
| pathTo root-to-node | Parent links are followed in the right direction. |
| children order, roots via null | Creation order is kept. |
| unknown parents / ids | Errors instead of silent corruption. |
| duplicate id | Defends against a bad id generator. |
| nodes are frozen | Nodes are immutable. |
| activePath follows latest | New messages become active. |
| edit adds a sibling, old branch kept | Append-only edits and sibling numbering. |
| switchTo brings back the old branch | Branch switching with its own continuation. |
| switchTo deep node | Ancestors are activated too. |
| editing the root | Multiple roots work. |
| exportThread | The LLM-ready format, for active path or a chosen leaf. |
| prune counts and cleans up | Subtree removal and sibling renumbering. |
| pruning the active branch | Fallback to the latest sibling; empty tree after removing the root. |
| stats | One traversal computes all four numbers. |

## How to test

```bash
cd practice/ai
npm test -- 024
npx vitest 024                  # watch mode
npx vitest run 024 -t "L2"      # one level
npm run test:solution -- 024
```

## Follow-up questions to expect

- **"How would you store this in Postgres?"** A `messages` table with `id`, `conversation_id`, `parent_id`, `role`, `content`, `created_at`, plus an index on `(conversation_id, parent_id)`. Store the active choice either as a `current_leaf_id` on the conversation, or as an `active_child_id` column on each message. Load a whole conversation with one query by `conversation_id` and build the tree in memory, or use a recursive CTE for the path.
- **"Which branch do you send to the LLM?"** Only the active path, via `exportThread`. The other branches are invisible to the model. That is the point of branching: an edit restarts the conversation from that point.
- **"How do you handle feedback (thumbs up/down) on a regenerated reply?"** Attach feedback to the node id. Because nodes are never mutated, the rating always refers to the exact text the user saw. Pairs of sibling replies with different ratings are also useful preference data.
- **"Should prune really delete?"** In production, usually soft-delete (a `deleted_at` column) for audit and undo, then hard-delete later for privacy requests. Make sure deleted content is excluded from exports and from any training data.
- **"How do you sync this across two devices?"** Messages are append-only and have unique ids, so merging is easy: take the union of nodes. Only the active pointers conflict, and "last write wins" is usually fine for them.
