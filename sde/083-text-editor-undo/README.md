# 083 · Text editor with undo/redo

**Topic:** LLD, command pattern, data structures for text · **Asked at:** Microsoft, Google, Atlassian, Adobe, Zoho

Build the core of a text editor: a cursor, typing and backspace, undo and redo, and a storage structure that stays fast for large documents. Write your code in `src/index.ts`, then run the tests.

```bash
npm test -- 083                # your code
npm run test:solution -- 083   # the reference solution
```

---

## L1 · Cursor, insert, backspace

```ts
const ed = new TextEditor('helld');
ed.moveCursor(3);          // hel|ld
ed.insert('lo wor');       // 'hello world', cursor 9
ed.backspace(3);           // returns 'wor', text 'hello ld', cursor 6
ed.cursor;                 // 6
```

- `new TextEditor(initial = '')`. The cursor starts at the **end** of the initial text.
- `text`, `cursor` and `length` are read-only getters.
- `moveCursor(pos)` clamps `pos` to `[0, length]`. It never throws.
- `insert(text)` inserts at the cursor and moves the cursor to just after the inserted text. An empty string does nothing.
- `backspace(count = 1)` deletes up to `count` characters **before** the cursor (fewer if the cursor is near the start), moves the cursor back, and returns the deleted text (`''` if nothing was deleted).

## L2 · Undo and redo (command pattern)

- `undo()` reverts the latest edit and returns `true`, or returns `false` if there is nothing to undo. `redo()` re-applies the latest undone edit the same way.
- `canUndo` and `canRedo` are boolean getters.
- Undo puts the cursor back where it was **before** the edit. Redo puts it where it was **after** the edit.
- Only `insert`, `backspace` and `replaceAll` (L3) are edits. `moveCursor` and no-op edits (empty insert, backspace at position 0) are not recorded.
- Any new edit clears the redo history.
- `group(fn)` runs `fn` and returns its result. All edits made inside become **one** undo step. Groups can be nested: inner groups merge into the outermost one. A group with no edits adds nothing to the history.

## L3 · Piece table, find and replace

- Export a `PieceTable` class and use it for the editor's text:
  - `new PieceTable(initial = '')`, `length`, `getText()`.
  - `insert(pos, text)` and `delete(pos, length)`, which returns the removed text. Invalid positions or lengths (negative, non-integer, past the end) throw `RangeError`.
  - `pieceCount`: the number of pieces. Typing many characters one after another at the same spot must **not** add a piece per character (appending 1,000 characters at the end of `'start '` leaves 2 pieces).
- 5,000 mixed edits at random positions must finish well under 1.5 seconds.
- `findAll(query)` returns the start positions of all **non-overlapping** matches, scanning left to right. An empty query returns `[]`.
- `replaceAll(query, replacement)` replaces every match and returns how many it replaced. It is **one** undo step. The cursor stays where it was (clamped to the new length), and undo restores it exactly.

---

When you're done, or stuck, read [SOLUTION.md](./SOLUTION.md).
