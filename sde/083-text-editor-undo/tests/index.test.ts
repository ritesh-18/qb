import { describe, it, expect } from 'vitest';
import { TextEditor, PieceTable } from '../src/index';

describe('L1 · insert and delete at the cursor', () => {
  it('starts with the cursor at the end of the initial text', () => {
    const ed = new TextEditor('hello');
    expect(ed.text).toBe('hello');
    expect(ed.cursor).toBe(5);
    expect(new TextEditor().text).toBe('');
  });

  it('inserts at the cursor and moves the cursor after the inserted text', () => {
    const ed = new TextEditor('helld');
    ed.moveCursor(3);
    ed.insert('lo wor');
    expect(ed.text).toBe('hello world');
    expect(ed.cursor).toBe(9);
  });

  it('backspace deletes before the cursor and returns what it removed', () => {
    const ed = new TextEditor('hello world');
    ed.moveCursor(5);
    expect(ed.backspace(2)).toBe('lo');
    expect(ed.text).toBe('hel world');
    expect(ed.cursor).toBe(3);
    expect(ed.backspace()).toBe('l');
  });

  it('backspace never goes past the start', () => {
    const ed = new TextEditor('abc');
    ed.moveCursor(2);
    expect(ed.backspace(10)).toBe('ab');
    expect(ed.text).toBe('c');
    expect(ed.backspace()).toBe('');
    expect(ed.cursor).toBe(0);
  });

  it('moveCursor clamps to the document', () => {
    const ed = new TextEditor('abc');
    ed.moveCursor(-5);
    expect(ed.cursor).toBe(0);
    ed.moveCursor(99);
    expect(ed.cursor).toBe(3);
    expect(ed.length).toBe(3);
  });
});

describe('L2 · undo and redo with grouping', () => {
  it('undo and redo single edits, restoring the cursor', () => {
    const ed = new TextEditor('');
    ed.insert('hello');
    ed.insert(' world');
    ed.moveCursor(0);
    expect(ed.undo()).toBe(true);
    expect(ed.text).toBe('hello');
    expect(ed.cursor).toBe(5);
    expect(ed.redo()).toBe(true);
    expect(ed.text).toBe('hello world');
    expect(ed.cursor).toBe(11);
  });

  it('undo of a backspace brings the text back', () => {
    const ed = new TextEditor('abcdef');
    ed.moveCursor(4);
    ed.backspace(2);
    ed.undo();
    expect(ed.text).toBe('abcdef');
    expect(ed.cursor).toBe(4);
  });

  it('returns false when there is nothing to undo or redo', () => {
    const ed = new TextEditor('x');
    expect(ed.canUndo).toBe(false);
    expect(ed.undo()).toBe(false);
    expect(ed.redo()).toBe(false);
    ed.insert(''); // empty insert is not an edit
    expect(ed.canUndo).toBe(false);
  });

  it('a new edit clears the redo stack', () => {
    const ed = new TextEditor('');
    ed.insert('a');
    ed.insert('b');
    ed.undo();
    expect(ed.canRedo).toBe(true);
    ed.insert('c');
    expect(ed.canRedo).toBe(false);
    expect(ed.redo()).toBe(false);
    expect(ed.text).toBe('ac');
  });

  it('group() turns several edits into one undo step, including nested groups', () => {
    const ed = new TextEditor('x');
    const result = ed.group(() => {
      ed.insert('1');
      ed.group(() => {
        ed.insert('2');
        ed.backspace();
      });
      ed.insert('3');
      return 'done';
    });
    expect(result).toBe('done');
    expect(ed.text).toBe('x13');
    ed.undo();
    expect(ed.text).toBe('x');
    expect(ed.cursor).toBe(1);
    ed.redo();
    expect(ed.text).toBe('x13');
    expect(ed.canUndo).toBe(true);
    ed.undo();
    expect(ed.canUndo).toBe(false);
  });

  it('many undos walk back to the start in order', () => {
    const ed = new TextEditor('');
    for (const ch of 'abcde') ed.insert(ch);
    const seen: string[] = [];
    while (ed.undo()) seen.push(ed.text);
    expect(seen).toEqual(['abcd', 'abc', 'ab', 'a', '']);
  });
});

describe('L3 · piece table, find and replace', () => {
  it('PieceTable supports insert and delete anywhere', () => {
    const pt = new PieceTable('the fox');
    pt.insert(4, 'quick ');
    pt.insert(pt.length, ' jumps');
    expect(pt.getText()).toBe('the quick fox jumps');
    expect(pt.delete(4, 6)).toBe('quick ');
    expect(pt.getText()).toBe('the fox jumps');
    expect(pt.delete(0, 0)).toBe('');
    expect(pt.length).toBe(13);
  });

  it('PieceTable delete can span several pieces', () => {
    const pt = new PieceTable('AAAA');
    pt.insert(2, 'BB');
    pt.insert(6, 'CC'); // AABBAACC
    expect(pt.getText()).toBe('AABBAACC');
    expect(pt.delete(1, 6)).toBe('ABBAAC');
    expect(pt.getText()).toBe('AC');
  });

  it('PieceTable rejects out-of-range positions with RangeError', () => {
    const pt = new PieceTable('abc');
    expect(() => pt.insert(4, 'x')).toThrow(RangeError);
    expect(() => pt.insert(-1, 'x')).toThrow(RangeError);
    expect(() => pt.delete(2, 5)).toThrow(RangeError);
  });

  it('typing in one place does not create a piece per keystroke', () => {
    const pt = new PieceTable('start ');
    for (let i = 0; i < 1000; i++) pt.insert(pt.length, 'x');
    expect(pt.pieceCount).toBe(2);
    expect(pt.length).toBe(1006);
  });

  it('handles 5k edits at many positions quickly', () => {
    const ed = new TextEditor('');
    let seed = 7;
    const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const start = performance.now();
    for (let i = 0; i < 5_000; i++) {
      ed.moveCursor(Math.floor(rand() * (ed.length + 1)));
      if (i % 5 === 4) ed.backspace();
      else ed.insert('ab');
    }
    expect(performance.now() - start).toBeLessThan(1500);
    expect(ed.length).toBeGreaterThan(5_000);
  });

  it('findAll returns non-overlapping match positions', () => {
    const ed = new TextEditor('aaaa banana');
    expect(ed.findAll('aa')).toEqual([0, 2]);
    expect(ed.findAll('ana')).toEqual([6]);
    expect(ed.findAll('')).toEqual([]);
    expect(ed.findAll('zzz')).toEqual([]);
  });

  it('replaceAll replaces every match as one undo step', () => {
    const ed = new TextEditor('let a = 1; let b = a;');
    ed.moveCursor(3);
    expect(ed.replaceAll('let', 'const')).toBe(2);
    expect(ed.text).toBe('const a = 1; const b = a;');
    expect(ed.replaceAll('nothing', 'x')).toBe(0);
    ed.undo();
    expect(ed.text).toBe('let a = 1; let b = a;');
    expect(ed.cursor).toBe(3);
    ed.redo();
    expect(ed.text).toBe('const a = 1; const b = a;');
  });
});
