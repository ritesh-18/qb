# 083 · Text editor with undo/redo: Solution and analysis

## Why interviewers ask this

- **It's the textbook use of the command pattern.** The command pattern means "turn each action into an object that knows how to do and undo itself". Interviewers want to see that you record *what changed* (position and text), not snapshots of the whole document.
- **It has real edge cases.** Where does the cursor go after undo? What happens to redo after a new edit? How does "replace all" undo in one step? These are the bugs users notice in real editors.
- **L3 tests data-structure judgement.** A plain string is fine for a text box, but every insert copies the whole string. VS Code moved to a piece table (more precisely, a "piece tree") for large files, and Word used piece tables for decades. Knowing why is an SDE-2 signal.

**At SDE-2 level, they expect you to:** write L1 and L2 cleanly in about 30 minutes, explain the command objects and the two stacks clearly, and explain a piece table or rope well enough to sketch it, even if you don't finish it.

## The key idea

**Undo is two stacks of reversible edits.**

```
 edit:  apply, push on UNDO, clear REDO
 undo:  pop UNDO, revert it, push on REDO
 redo:  pop REDO, apply it, push on UNDO

 Each entry: { edits: [{kind:'insert', pos:3, text:'lo'}], cursorBefore: 3, cursorAfter: 5 }
```

Every edit is either an insert or a delete, and each is the exact inverse of the other. So storing `{ kind, pos, text }` is enough to undo anything. For a delete, you must save the **deleted text**, or you can't put it back.

**A piece table never edits text in place.**

```
 original: "the fox"          (read-only)
 add:      "quick "           (append-only)

 pieces:  [orig 0..4] [add 0..6] [orig 4..7]   →  "the " + "quick " + "fox"
```

An insert appends to the `add` buffer and splits one piece into three. A delete trims or splits pieces. No big string is ever copied.

## L1 → L2 → L3

| Level | What's added | Design decision |
| --- | --- | --- |
| L1 | cursor, insert, backspace | Clamp the cursor. Backspace returns what it deleted, because undo will need it. |
| L2 | undo/redo, grouping | Command objects with an inverse. Two stacks. A group is one history entry holding a list of edits. |
| L3 | piece table, find, replace all | Store text as pieces over two buffers. Replace all runs right to left inside a group. |

### Cursor rules

Each history entry stores `cursorBefore` and `cursorAfter`. Undo restores `cursorBefore`, redo restores `cursorAfter`. Trying to compute the cursor from the edit (for example "after undoing an insert, put the cursor at `pos`") breaks for groups and for replace all.

### Grouping

Users expect "undo" to undo a whole action: a paste, an auto-format, a replace all. `group(fn)` opens an entry, every edit inside adds to it, and closing it pushes one entry. A depth counter makes nested groups merge into the outer one, and `finally` makes sure the group closes even if `fn` throws.

Real editors also merge **typing**: consecutive single-character inserts become one undo step until you pause or move the cursor. That's a natural follow-up, and it builds on the same mechanism.

### Why right to left in replace all?

If you replace the first match first, and the replacement has a different length, every later position shifts. Going from the last match to the first keeps earlier positions valid without any arithmetic.

### Piece table detail: coalescing

If every keystroke created a new piece, typing a long paragraph would create thousands of pieces and slow every lookup. The fix: when you insert right where the previous piece ends, and that piece ends at the current end of the `add` buffer, just make that piece longer. Typing in one place then costs O(1) pieces.

## Solution

See [`solution/index.ts`](./solution/index.ts). The important parts:

```ts
private record(edit: Edit, cursorAfter: number): void {
  const cursorBefore = this.cur;
  this.apply(edit);
  this.cur = cursorAfter;
  if (this.openGroup) this.openGroup.edits.push(edit);
  else {
    this.undoStack.push({ edits: [edit], cursorBefore, cursorAfter });
    this.redoStack = [];               // a new edit kills the old future
  }
}

undo(): boolean {
  const entry = this.undoStack.pop();
  if (!entry) return false;
  for (let i = entry.edits.length - 1; i >= 0; i--) this.revert(entry.edits[i]!);   // reverse order
  this.cur = entry.cursorBefore;
  this.redoStack.push(entry);
  return true;
}

// PieceTable.insert: split the piece that contains pos into three
const cut = pos - offset;
this.pieces.splice(i, 1,
  { source: p.source, start: p.start, length: cut },
  { source: 'add', start: addStart, length: text.length },
  { source: p.source, start: p.start + cut, length: p.length - cut });
```

## Complexity

Let `n` be the document length and `p` the number of pieces.

| Operation | Plain string | Piece table (this solution) |
| --- | --- | --- |
| insert / delete | O(n) copy | O(p) to find the piece, no text copied |
| `getText()` | O(1) | O(n) |
| undo / redo | same as the edits they replay | same |
| `findAll` | O(n · m) worst case with `indexOf` | builds the text first: O(n) + search |
| Space | O(n) | O(original + everything ever typed + p) |

A production piece table keeps pieces in a balanced tree keyed by offset (VS Code's "piece tree"), making the lookup O(log p).

## Common mistakes

1. **Snapshotting the whole document for every undo step.** It works for tiny texts and uses O(n) memory per keystroke for big ones.
2. **Not saving the deleted text.** Then undo of a delete has nothing to re-insert.
3. **Forgetting to clear redo on a new edit.** Redo would then re-apply an edit on top of text it no longer matches.
4. **Undoing a group's edits in forward order.** Later edits depend on earlier ones. Revert them in reverse.
5. **Recording no-op edits.** An empty insert or a backspace at position 0 would add an undo step that does nothing, so the user presses undo and "nothing happens".
6. **Replace all from left to right with stale positions.** The second replacement lands in the wrong place when lengths differ.
7. **Letting `findAll` return overlapping matches** (`'aa'` in `'aaaa'` at 0, 1, 2). Replacing overlapping matches is undefined. Skip past each match.
8. **A piece per keystroke.** It turns typing into O(p) per character with `p` growing forever.

## The tests, and what they prove

| Test | Why it exists |
| --- | --- |
| cursor starts at the end | The constructor contract. |
| insert moves the cursor | Insert in the middle, cursor after the inserted text. |
| backspace returns removed text | Needed later for undo. |
| backspace never goes past the start | Clamping instead of throwing. |
| moveCursor clamps | No exceptions for out-of-range moves. |
| undo/redo restore the cursor | `cursorBefore` and `cursorAfter`. |
| undo of a backspace | The deleted text was saved. |
| nothing to undo, empty insert | No-op edits are not recorded. |
| new edit clears redo | Mistake 3. |
| group, including nested | One step, reverse order on undo, return value passed through. |
| many undos in order | The stack order is right. |
| PieceTable insert and delete | Middle, start and end insertions. |
| delete spanning pieces | Trimming and splitting several pieces at once. |
| RangeError | Input validation. |
| typing does not create a piece per keystroke | Coalescing (mistake 8). |
| 5k edits quickly | A rough performance bound. |
| findAll non-overlapping | Mistake 7. |
| replaceAll is one undo step | Grouping and right-to-left replacement. |

## How to test

```bash
cd practice/sde
npm test -- 083
npx vitest 083                  # watch mode
npx vitest run 083 -t "L2"      # one level
npm run test:solution -- 083
```

## Follow-up questions to expect

- **"Rope or piece table?"** A rope is a balanced binary tree of string chunks. Inserts and deletes are O(log n), and it's easy to share structure between versions. A piece table is simpler, keeps the original file untouched (good for huge files loaded from disk), and makes undo cheap because buffers are append-only. VS Code uses a piece tree. Xi editor and many functional-language editors use ropes.
- **"Merge consecutive typing into one undo step."** When recording an insert, if the previous entry is a single insert that ends exactly at this position, and it was recent (for example within one second), extend it instead of pushing a new entry. Break the merge on cursor moves, deletes or a pause.
- **"Two people edit the same document (Google Docs)."** Local undo stacks are no longer enough: positions shift because of the other person's edits. You need operational transformation (OT, used by Google Docs) or CRDTs (used by Figma-style and local-first editors) to transform or merge edits so everyone converges on the same text.
- **"Undo history uses too much memory."** Cap the stack (for example 1,000 entries), or drop old entries into a compressed form. With a piece table, an edit only stores positions and short strings, so it's already small.
- **"Find with regex and case-insensitive search?"** Use `RegExp` with the `g` flag and `lastIndex`, and handle zero-length matches by advancing one character to avoid an infinite loop. For huge files, search the buffers piece by piece and handle matches that span piece boundaries.
- **"Multiple cursors?"** Keep an array of cursors sorted by position, apply edits from last to first (the same trick as replace all), and record them all as one group.
