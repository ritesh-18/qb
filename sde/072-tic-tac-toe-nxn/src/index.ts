// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type Player = 'X' | 'O';
export type Status = 'playing' | 'X' | 'O' | 'draw';
export type Cell = Player | null;

export class InvalidMoveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidMoveError';
  }
}

// L1
export class TicTacToe {
  constructor(n: number) {
    throw new Error('TODO: implement TicTacToe');
  }

  get status(): Status {
    throw new Error('TODO');
  }

  get currentPlayer(): Player {
    throw new Error('TODO');
  }

  get(row: number, col: number): Cell {
    throw new Error('TODO');
  }

  move(row: number, col: number): Status {
    throw new Error('TODO');
  }
}

// L2
export interface KInARowOptions {
  rows: number;
  cols: number;
  k: number;
}

export class KInARowGame {
  readonly rows: number = 0;
  readonly cols: number = 0;
  readonly k: number = 0;

  constructor(opts: KInARowOptions) {
    throw new Error('TODO: implement KInARowGame');
  }

  get status(): Status {
    throw new Error('TODO');
  }

  get currentPlayer(): Player {
    throw new Error('TODO');
  }

  get(row: number, col: number): Cell {
    throw new Error('TODO');
  }

  move(row: number, col: number): Status {
    throw new Error('TODO');
  }

  // L3
  undo(): boolean {
    throw new Error('TODO');
  }

  redo(): boolean {
    throw new Error('TODO');
  }
}

// L3
export interface BestMove {
  row: number;
  col: number;
  score: number;
  nodes: number;
}

export function bestMove(board: Cell[][], player: Player): BestMove {
  throw new Error('TODO');
}
