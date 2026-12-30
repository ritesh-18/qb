// ---------- L3: piece table ----------

interface Piece {
  source: 'original' | 'add';
  start: number;
  length: number;
}

/**
 * Text is stored as two buffers that are never edited in place:
 *   original: the starting text (read-only)
 *   add:      everything ever typed (append-only)
 * The document is a list of pieces, each pointing at a slice of one buffer.
 */
export class PieceTable {
  private readonly original: string;
  private add = '';
  private pieces: Piece[] = [];
  private len: number;

  constructor(initial = '') {
    this.original = initial;
    this.len = initial.length;
    if (initial.length > 0) this.pieces.push({ source: 'original', start: 0, length: initial.length });
  }

  get length(): number {
    return this.len;
  }

  get pieceCount(): number {
    return this.pieces.length;
  }

  getText(): string {
    let out = '';
    for (const p of this.pieces) out += this.buf(p).slice(p.start, p.start + p.length);
    return out;
  }

  insert(pos: number, text: string): void {
    this.checkPos(pos, this.len);
    if (text.length === 0) return;
    const addStart = this.add.length;
    this.add += text;
    this.len += text.length;

    let offset = 0;
    for (let i = 0; i <= this.pieces.length; i++) {
      const p = this.pieces[i];
      if (!p || pos === offset) {
        // Inserting exactly between pieces. If the previous piece ends where the add
        // buffer ended, just extend it: this keeps typing at one spot to a single piece.
        const prev = this.pieces[i - 1];
        if (prev && prev.source === 'add' && prev.start + prev.length === addStart) {
          prev.length += text.length;
        } else {
          this.pieces.splice(i, 0, { source: 'add', start: addStart, length: text.length });
        }
        return;
      }
      if (pos < offset + p.length) {
        const cut = pos - offset;
        this.pieces.splice(
          i,
          1,
          { source: p.source, start: p.start, length: cut },
          { source: 'add', start: addStart, length: text.length },
          { source: p.source, start: p.start + cut, length: p.length - cut },
        );
        return;
      }
      offset += p.length;
    }
  }

  /** Removes `length` characters starting at `pos` and returns them. */
  delete(pos: number, length: number): string {
    this.checkPos(pos, this.len);
    if (!Number.isInteger(length) || length < 0 || pos + length > this.len) {
      throw new RangeError(`cannot delete ${length} chars at ${pos}`);
    }
    if (length === 0) return '';
    const end = pos + length;
    const next: Piece[] = [];
    let removed = '';
    let offset = 0;
    for (const p of this.pieces) {
      const pStart = offset;
      const pEnd = offset + p.length;
      offset = pEnd;
      if (pEnd <= pos || pStart >= end) {
        next.push(p);
        continue;
      }
      const cutFrom = Math.max(pos, pStart) - pStart;
      const cutTo = Math.min(end, pEnd) - pStart;
      removed += this.buf(p).slice(p.start + cutFrom, p.start + cutTo);
      if (cutFrom > 0) next.push({ source: p.source, start: p.start, length: cutFrom });
      if (cutTo < p.length) next.push({ source: p.source, start: p.start + cutTo, length: p.length - cutTo });
    }
    this.pieces = next;
    this.len -= length;
    return removed;
  }

  private buf(p: Piece): string {
    return p.source === 'original' ? this.original : this.add;
  }

  private checkPos(pos: number, max: number): void {
    if (!Number.isInteger(pos) || pos < 0 || pos > max) throw new RangeError(`position ${pos} out of range`);
  }
}

// ---------- L1 / L2: editor with command-pattern undo ----------

interface Edit {
  kind: 'insert' | 'delete';
  pos: number;
  text: string;
}

interface HistoryEntry {
  edits: Edit[];
  cursorBefore: number;
  cursorAfter: number;
}

export class TextEditor {
  private readonly doc: PieceTable;
  private cur: number;
  private undoStack: HistoryEntry[] = [];
  private redoStack: HistoryEntry[] = [];
  private openGroup: HistoryEntry | null = null;
  private groupDepth = 0;

  constructor(initial = '') {
    this.doc = new PieceTable(initial);
    this.cur = initial.length;
  }

  get text(): string {
    return this.doc.getText();
  }

  get cursor(): number {
    return this.cur;
  }

  get length(): number {
    return this.doc.length;
  }

  moveCursor(pos: number): void {
    this.cur = Math.max(0, Math.min(this.doc.length, Math.trunc(pos)));
  }

  insert(text: string): void {
    if (text.length === 0) return;
    this.record({ kind: 'insert', pos: this.cur, text }, this.cur + text.length);
  }

  backspace(count = 1): string {
    const n = Math.min(Math.max(0, Math.trunc(count)), this.cur);
    if (n === 0) return '';
    const pos = this.cur - n;
    const text = this.text.slice(pos, this.cur);
    this.record({ kind: 'delete', pos, text }, pos);
    return text;
  }

  // ---------- L2 ----------

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  undo(): boolean {
    const entry = this.undoStack.pop();
    if (!entry) return false;
    for (let i = entry.edits.length - 1; i >= 0; i--) this.revert(entry.edits[i]!);
    this.cur = entry.cursorBefore;
    this.redoStack.push(entry);
    return true;
  }

  redo(): boolean {
    const entry = this.redoStack.pop();
    if (!entry) return false;
    for (const e of entry.edits) this.apply(e);
    this.cur = entry.cursorAfter;
    this.undoStack.push(entry);
    return true;
  }

  /** Every edit made inside `fn` becomes one undo step. Nested groups merge into the outer one. */
  group<T>(fn: () => T): T {
    if (this.groupDepth++ === 0) this.openGroup = { edits: [], cursorBefore: this.cur, cursorAfter: this.cur };
    try {
      return fn();
    } finally {
      if (--this.groupDepth === 0) {
        const g = this.openGroup!;
        this.openGroup = null;
        if (g.edits.length > 0) {
          g.cursorAfter = this.cur;
          this.undoStack.push(g);
          this.redoStack = [];
        }
      }
    }
  }

  // ---------- L3 ----------

  findAll(query: string): number[] {
    if (query.length === 0) return [];
    const text = this.text;
    const out: number[] = [];
    for (let i = text.indexOf(query); i !== -1; i = text.indexOf(query, i + query.length)) out.push(i);
    return out;
  }

  replaceAll(query: string, replacement: string): number {
    const hits = this.findAll(query);
    if (hits.length === 0) return 0;
    const cursorBefore = this.cur;
    this.group(() => {
      // Right to left, so earlier positions stay valid.
      for (let i = hits.length - 1; i >= 0; i--) {
        const pos = hits[i]!;
        this.record({ kind: 'delete', pos, text: query }, this.cur);
        if (replacement) this.record({ kind: 'insert', pos, text: replacement }, this.cur);
      }
      this.cur = Math.min(cursorBefore, this.doc.length);
    });
    return hits.length;
  }

  // ---------- internals ----------

  private record(edit: Edit, cursorAfter: number): void {
    const cursorBefore = this.cur;
    this.apply(edit);
    this.cur = cursorAfter;
    if (this.openGroup) {
      this.openGroup.edits.push(edit);
    } else {
      this.undoStack.push({ edits: [edit], cursorBefore, cursorAfter });
      this.redoStack = []; // a new edit makes the old "future" unreachable
    }
  }

  private apply(e: Edit): void {
    if (e.kind === 'insert') this.doc.insert(e.pos, e.text);
    else this.doc.delete(e.pos, e.text.length);
  }

  private revert(e: Edit): void {
    if (e.kind === 'insert') this.doc.delete(e.pos, e.text.length);
    else this.doc.insert(e.pos, e.text);
  }
}
