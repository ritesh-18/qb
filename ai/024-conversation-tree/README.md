# 024 · Conversation Branching

**Topic:** chat data modelling · **Why it matters:** "edit message" and "regenerate" in ChatGPT and Claude don't overwrite history; they create branches. Storing a chat as a tree is how you support that without losing anything.

Build a conversation stored as a tree of messages linked by parent ids. Write your code in `src/index.ts`. Ids and timestamps come from injected functions, so tests are deterministic.

```bash
npm test -- 024
npm run test:solution -- 024
```

```ts
type ChatNode = { id: string; parentId: string | null; role: 'system' | 'user' | 'assistant'; content: string; createdAt: number };
```

---

## L1 · Messages with parent ids

```ts
const t = new ConversationTree();
const q = t.add(null, 'user', 'What is RAG?');
const a = t.add(q.id, 'assistant', 'Retrieval-augmented generation is ...');
t.pathTo(a.id); // [q, a]
```

- `new ConversationTree({ idGen?, now? })`. Default `idGen` returns `'n1'`, `'n2'`, ...; default `now` is `Date.now`.
- `add(parentId, role, content)` creates a node with `id = idGen()` and `createdAt = now()`, and returns it. `parentId = null` makes a root. The returned node is **frozen** (`Object.freeze`).
  - Unknown `parentId` → `Error` whose message contains `"unknown"`.
  - If `idGen` returns an id that already exists → `Error` containing `"duplicate"`.
- `get(id)` returns the node or `undefined`.
- `children(id)` returns the children in creation order. `children(null)` returns the roots. Unknown id → `"unknown"` error.
- `pathTo(id)` returns the nodes from the root down to `id`. Unknown id → `"unknown"` error.

## L2 · Edit creates a branch; switch branches

Every parent remembers which of its children is **active** (the one the user is looking at). There is also an active root.

- `add` makes the new node the active child of its parent.
- `edit(id, content)` does **not** change the node. It adds a **new sibling** (same parent, same role) with the new content, makes it active, and returns it. The old node and everything under it stay in the tree.
- `switchTo(id)` makes `id` visible: `id` becomes active at its parent, and every ancestor becomes active at its own parent too.
- `activePath()` starts from the active root and follows active children down to a leaf. An empty tree returns `[]`.
- `siblingInfo(id)` returns `{ index, total }`, where `index` is 1-based in creation order. This is what a UI shows as "< 2 / 3 >".

## L3 · Export, prune, stats

- `exportThread(leafId?)` returns `{ role, content }[]` (no ids or timestamps): the path to `leafId`, or the active path if no id is given. This is what you send to the LLM.
- `prune(id)` deletes the node and its whole subtree and returns how many nodes were removed. If the pruned node was the active child, the parent's active child becomes the **most recently created remaining sibling**, or none if there are no siblings left. Unknown id → `"unknown"` error.
- `stats()` returns `{ nodes, leaves, branchPoints, maxDepth }`:
  - `leaves`: nodes with no children.
  - `branchPoints`: nodes with more than one child.
  - `maxDepth`: number of nodes on the longest root-to-leaf path (a single root is depth 1, an empty tree is 0).

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
