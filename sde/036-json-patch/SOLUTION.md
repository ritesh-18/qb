# 036 · JSON diff and patch: Solution and analysis

## Why interviewers ask this

- **It's recursion on real data.** Most backend work is moving JSON around. Walking two trees at once, building paths as you go, and handling "same key, different type" shows how comfortable you are with recursive code.
- **Patches are everywhere in production.** HTTP `PATCH` with `application/json-patch+json` (RFC 6902), Kubernetes `kubectl patch`, MongoDB update operators, audit logs ("what changed?"), undo stacks, and syncing settings between devices all use some form of diff and patch.
- **Merge is the heart of collaboration.** Git does three-way merges of text. Config tools, CMSs and offline-first apps do the same for JSON. Interviewers use L3 to see if you can define clear rules for conflicts.

**At SDE-2 level, they expect you to:** write `diff` and `apply` cleanly with correct path escaping, keep `apply` atomic (all or nothing), explain why `test` exists (optimistic concurrency), and reason about three-way merge rules and their limits.

## The key idea

**Diff** walks both trees together:

```
a = { user: { theme: 'dark', lang: 'en' }, beta: true }
b = { user: { theme: 'light', lang: 'en' }, plan: 'pro' }

root: both objects → compare keys
  beta  only in a           → remove /beta
  user  in both → recurse
     theme 'dark' ≠ 'light' → replace /user/theme
     lang  equal            → nothing
  plan  only in b           → add /plan
```

**Apply** walks a JSON Pointer to the *parent* of the target, then acts on the last segment. For arrays, `add` inserts and shifts, `remove` deletes and shifts.

**Three-way merge** compares each side with the common ancestor:

```
base   ours   theirs    result
  1      1       2        2        only theirs changed
  1      3       1        3        only ours changed
  1      4       4        4        same change on both sides
  1      5       6        conflict (keep ours, report it)
```

Without `base`, you couldn't tell "they changed it" from "we changed it". That's why two-way merges can't be done safely.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | `deepEqual`, `diff` | Recurse only into object/object pairs. Arrays are atomic. Deterministic op order (removes first). |
| L2 | `apply` with `test` and arrays | Clone first, then mutate the clone. Any error throws `PatchError` with the op index, and the caller's document is untouched. |
| L3 | `invert`, `merge3` | Inverse ops need the old values, so `invert` replays the patch on a copy. Merge decides per key using `base`. |

### Why are arrays atomic in `diff`?

Diffing arrays well means finding the longest common subsequence (LCS), which is O(n × m) and produces ops whose indexes shift as earlier ops apply. Many real tools (including Kubernetes' strategic merge patch) give arrays special rules or identify items by a key such as `id`. For the interview, say this out loud and offer LCS as an extension.

### Why clone before applying?

RFC 6902 says a patch is atomic: if any operation fails, none of it applies. Cloning first and only returning the clone at the end gives this for free. The alternative is to apply in place and keep an undo log, which is faster for huge documents. `structuredClone` is built into Node 17+.

### What is `test` for?

It's optimistic concurrency. A client sends `test /version 3` then `replace /version 4` plus its edits. If someone else already changed the document, the test fails and nothing is applied. It's the JSON Patch version of an `ETag` / `If-Match` check.

### Inverting needs the document

`replace /a 5` doesn't say what `/a` was before. So `invert` replays the patch step by step on a copy and records the old value before each step. Undo stacks in editors store exactly this.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
function walk(a: JsonValue, b: JsonValue, path: string, ops: Operation[]): void {
  if (deepEqual(a, b)) return;
  if (!isObject(a) || !isObject(b)) { ops.push({ op: 'replace', path, value: b }); return; }
  for (const key of Object.keys(a)) if (!Object.hasOwn(b, key)) ops.push({ op: 'remove', path: join(path, key) });
  for (const key of Object.keys(b)) {
    if (!Object.hasOwn(a, key)) ops.push({ op: 'add', path: join(path, key), value: b[key]! });
    else walk(a[key]!, b[key]!, join(path, key), ops);
  }
}

// JSON Pointer escaping: order matters ("~" first on the way in, "~1" first on the way out)
const escape = (key: string) => key.replace(/~/g, '~0').replace(/\//g, '~1');
const unescape = (seg: string) => seg.replace(/~1/g, '/').replace(/~0/g, '~');

function mergeValue(base, ours, theirs, path, conflicts) {
  if (deepEqual(ours, theirs)) return ours;
  if (deepEqual(base, ours)) return theirs;
  if (deepEqual(base, theirs)) return ours;
  if (isObject(ours) && isObject(theirs)) { /* merge key by key */ }
  conflicts.push({ path, base, ours, theirs });
  return ours;
}
```

## Complexity

Let `n` be the size of the documents (number of nodes).

| Operation | Time | Notes |
| --- | --- | --- |
| `deepEqual` | O(n) | |
| `diff` | O(n × depth) worst case | `deepEqual` runs at each level. Hashing subtrees once would make it O(n). |
| `apply` | O(n + total path length) | O(n) for the clone. |
| `invert` | O(n + p × (path + n)) | Clones the old values it records. |
| `merge3` | O(n × depth) | Same reason as `diff`. |

## Common mistakes

1. **Escaping in the wrong order.** Unescaping `~1` before `~0` is required: the key `"~1"` is written `~01`, and doing `~0` first would turn it into `/`.
2. **Treating `null` as an object.** `typeof null === 'object'`. Arrays are also objects. Check both.
3. **Mutating the input** in `apply`, so a failed patch leaves the caller's document half-changed.
4. **`add` on an array that overwrites** instead of inserting, or allowing an index past the end.
5. **Checking existence with `obj[key] !== undefined` or `key in obj`.** The first breaks on missing vs `undefined`, and the second is true for `constructor` or `toString` on every object, because it looks at the prototype. Use `Object.hasOwn(obj, key)`.
6. **Inverting `add` on an existing key as `remove`**, which loses the old value.
7. **Two-way merge**: treating "different from ours" as a conflict without checking `base`.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| deepEqual | Key order doesn't matter, array order does, `null` vs `{}`. |
| remove / replace / add order | The deterministic order the README defines. |
| nested objects, arrays atomic | Recursion and the array rule. |
| equal docs, root type change | `[]` and `replace ''`. |
| escaping keys, `constructor` key | Mistakes 1 and 5. |
| apply(a, diff(a, b)) == b | `diff` and `apply` agree, and `a` isn't mutated (mistake 3). |
| array add, append, remove, replace | Mistake 4. |
| test op | Deep-equal test and failure message. |
| PatchError index for many failures | Every error path reports which op failed. |
| add over existing key, root replace, escaped remove | RFC details. |
| no shared references | The result doesn't alias the patch values. |
| invert undoes a mixed patch | Covers every op type, including `-` and `test`. |
| invert exact ops | Reverse order and resolved `-` index. |
| merge different keys | The common, easy case. |
| conflicts and deletions | Conflict report, delete vs unchanged. |
| delete vs edit, identical edits | Mistake 7. |

## How to test

```bash
cd practice/sde
npm test -- 036
npx vitest 036                  # watch mode
npx vitest run 036 -t "L2"      # one level
npm run test:solution -- 036
```

## Follow-up questions to expect

- **"Diff arrays properly."** Use LCS (or Myers' diff algorithm, which Git uses) to find the minimal edit script, then emit `add` / `remove` ops with indexes adjusted as you go. For arrays of objects with an `id`, match items by id first; that's what most UIs want.
- **"Two users edit the same doc in real time."** Diff/patch with three-way merge works for occasional sync. For real-time collaboration, use **Operational Transformation** (Google Docs) or **CRDTs** (Figma-style systems, Yjs, Automerge), which merge concurrent edits without conflicts by design.
- **"Store the history of a document."** Store the full doc every N versions and patches in between, so you can rebuild any version quickly. Store inverse patches too if you need fast undo.
- **"PATCH endpoint: JSON Patch or JSON Merge Patch?"** RFC 7386 Merge Patch is simpler (send a partial object, `null` deletes) but can't express array inserts or set a value to `null`. RFC 6902 is precise and supports `test`. Many APIs accept merge patch for ease and JSON Patch for advanced clients.
- **"Security concerns when applying client patches?"** Restrict which paths can be changed (a client must not patch `/role` or `/balance`), cap patch size and depth, and validate the result against a schema before saving.
