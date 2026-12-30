// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

// L3: piece table. The editor should use it to store its text.
export class PieceTable {
  constructor(initial?: string) {
    throw new Error('TODO: implement PieceTable');
  }

  get length(): number {
    throw new Error('TODO');
  }

  get pieceCount(): number {
    throw new Error('TODO');
  }

  getText(): string {
    throw new Error('TODO');
  }

  insert(pos: number, text: string): void {
    throw new Error('TODO');
  }

  delete(pos: number, length: number): string {
    throw new Error('TODO');
  }
}

export class TextEditor {
  constructor(initial?: string) {
    throw new Error('TODO: implement TextEditor');
  }

  // L1
  get text(): string {
    throw new Error('TODO');
  }

  get cursor(): number {
    throw new Error('TODO');
  }

  get length(): number {
    throw new Error('TODO');
  }

  moveCursor(pos: number): void {
    throw new Error('TODO');
  }

  insert(text: string): void {
    throw new Error('TODO');
  }

  backspace(count?: number): string {
    throw new Error('TODO');
  }

  // L2
  get canUndo(): boolean {
    throw new Error('TODO');
  }

  get canRedo(): boolean {
    throw new Error('TODO');
  }

  undo(): boolean {
    throw new Error('TODO');
  }

  redo(): boolean {
    throw new Error('TODO');
  }

  group<T>(fn: () => T): T {
    throw new Error('TODO');
  }

  // L3
  findAll(query: string): number[] {
    throw new Error('TODO');
  }

  replaceAll(query: string, replacement: string): number {
    throw new Error('TODO');
  }
}
