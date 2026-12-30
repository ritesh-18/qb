# 036 · JSON diff and patch

**Topic:** tree recursion, immutability, sync and collaboration · **Asked at:** Atlassian, Postman, Notion, Microsoft, Zoho, Freshworks

Compute the difference between two JSON documents as a list of operations (like RFC 6902 JSON Patch), apply such a patch, undo it, and merge two people's edits. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 036                  # your code
npm run test:solution -- 036     # the reference solution
```

---

## L1 · Diff two documents

```ts
diff({ name: 'Asha', age: 30, city: 'Pune' }, { name: 'Asha', age: 31, team: 'core' });
// [
//   { op: 'remove',  path: '/city' },
//   { op: 'replace', path: '/age',  value: 31 },
//   { op: 'add',     path: '/team', value: 'core' },
// ]
```

- `deepEqual(a, b)` compares JSON values by structure. Objects are equal if they have the same keys with equal values (key order doesn't matter). Arrays must have the same items in the same order.
- `diff(a, b)` returns an `Operation[]` that turns `a` into `b`:
  - If `a` and `b` are deep-equal, return `[]`.
  - If both are plain objects (not arrays, not null), first emit `remove` for keys in `a` but not in `b` (in `a`'s key order), then go through `b`'s keys in order: `add` for new keys, and recurse into keys that exist in both.
  - Otherwise (primitives, arrays, or different types) emit one `replace` at the current path. **Arrays are compared as whole values** in this question.
- Paths are JSON Pointers: `''` is the whole document, `/a/b` is key `b` inside key `a`. In keys, `~` is written `~0` and `/` is written `~1`.

## L2 · Apply a patch (with `test` and arrays)

`apply(doc, patch)` returns a **new** document. It never modifies `doc` or the values inside the patch.

- `add`: on an object, sets the key (replacing it if it exists). On an array, **inserts** at the index (shifting later items). The index may equal the array length, and `-` means "append".
- `remove`: deletes the key, or removes the array item (shifting later items).
- `replace`: the target must already exist.
- `test`: the value at the path must be deep-equal to `value`. If not, the patch fails with a message containing `test failed`.
- Path `''` targets the root: `add`/`replace` swap the whole document, `remove` of the root is an error.
- Array indexes must be `0` or digits without a leading zero (`01` is invalid), and inside the array's bounds.
- Every failure throws a `PatchError` (exported, already written in the stub) whose `index` is the position of the failing operation in the patch. Failures include: missing path, index out of bounds, invalid index, path that doesn't start with `/`, failed `test`. Because the input is never changed, a failed patch has no effect.

## L3 · Undo and three-way merge

- `invert(doc, patch)` returns a patch that, applied to `apply(doc, patch)`, gives back `doc`. Work through the patch on a copy of `doc`, record the inverse of each operation, then reverse the list:
  - `add` of a new object key → `remove`. `add` over an existing key → `replace` with the old value.
  - `add` into an array → `remove` at the actual index (so `/list/-` becomes `/list/<old length>`).
  - `remove` → `add` with the removed value. `replace` → `replace` with the old value. `test` → nothing.
- `merge3(base, ours, theirs)` merges two edited versions of `base`. It returns `{ merged, conflicts }`:
  - If ours and theirs are equal, take it. If only one side changed from base, take that side.
  - If both changed and both are objects, merge key by key (missing key = `undefined`). Key order: base's keys, then new keys from ours, then from theirs. Keys whose merged value is `undefined` are left out.
  - Otherwise it's a **conflict**: keep **ours**, and add `{ path, base, ours, theirs }` to `conflicts` (missing values are `undefined`).

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
