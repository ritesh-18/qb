export type Player = 'X' | 'O';
export type Status = 'playing' | 'X' | 'O' | 'draw';
export type Cell = Player | null;

export class InvalidMoveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidMoveError';
  }
}

const other = (p: Player): Player => (p === 'X' ? 'O' : 'X');

/**
 * L1: N×N, a player wins by filling a whole row, column or diagonal.
 * One counter per row, column and diagonal. X adds +1, O adds -1.
 * A counter that reaches +n or -n is a win, so each move is O(1).
 */
export class TicTacToe {
  private readonly n: number;
  private readonly board: Cell[][];
  private readonly rows: number[];
  private readonly cols: number[];
  private diag = 0;
  private anti = 0;
  private moves = 0;
  private _status: Status = 'playing';
  private _current: Player = 'X';

  constructor(n: number) {
    if (!Number.isInteger(n) || n < 1) throw new RangeError('n must be an integer >= 1');
    this.n = n;
    this.board = Array.from({ length: n }, () => Array<Cell>(n).fill(null));
    this.rows = Array<number>(n).fill(0);
    this.cols = Array<number>(n).fill(0);
  }

  get status(): Status {
    return this._status;
  }

  get currentPlayer(): Player {
    return this._current;
  }

  get(row: number, col: number): Cell {
    this.checkBounds(row, col);
    return this.board[row]![col]!;
  }

  move(row: number, col: number): Status {
    if (this._status !== 'playing') throw new InvalidMoveError('game is over');
    this.checkBounds(row, col);
    if (this.board[row]![col] !== null) throw new InvalidMoveError('cell is taken');

    const p = this._current;
    const d = p === 'X' ? 1 : -1;
    const n = this.n;
    this.board[row]![col] = p;
    this.moves++;
    this.rows[row]! += d;
    this.cols[col]! += d;
    if (row === col) this.diag += d;
    if (row + col === n - 1) this.anti += d;

    const target = d * n;
    if (this.rows[row] === target || this.cols[col] === target || this.diag === target || this.anti === target) {
      this._status = p;
    } else if (this.moves === n * n) {
      this._status = 'draw';
    }
    this._current = other(p);
    return this._status;
  }

  private checkBounds(row: number, col: number): void {
    if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0 || row >= this.n || col >= this.n) {
      throw new InvalidMoveError(`(${row}, ${col}) is off the board`);
    }
  }
}

// ---------------------------------------------------------------- L2 + L3

export interface KInARowOptions {
  rows: number;
  cols: number;
  k: number;
}

const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], // horizontal
  [1, 0], // vertical
  [1, 1], // diagonal
  [1, -1], // anti-diagonal
];

/**
 * L2: Gomoku-style. Rows × cols board, K in a row wins.
 * Only the line through the last move can be new, so we count outwards
 * from it in 4 directions: O(k) per move.
 */
export class KInARowGame {
  readonly rows: number;
  readonly cols: number;
  readonly k: number;
  private readonly board: Cell[][];
  private history: Array<{ row: number; col: number }> = [];
  private redoStack: Array<{ row: number; col: number }> = [];
  private _status: Status = 'playing';

  constructor(opts: KInARowOptions) {
    const { rows, cols, k } = opts;
    for (const v of [rows, cols, k]) {
      if (!Number.isInteger(v) || v < 1) throw new RangeError('rows, cols and k must be integers >= 1');
    }
    if (k > Math.max(rows, cols)) throw new RangeError('k is larger than the board');
    this.rows = rows;
    this.cols = cols;
    this.k = k;
    this.board = Array.from({ length: rows }, () => Array<Cell>(cols).fill(null));
  }

  get status(): Status {
    return this._status;
  }

  get currentPlayer(): Player {
    return this.history.length % 2 === 0 ? 'X' : 'O';
  }

  get(row: number, col: number): Cell {
    this.checkBounds(row, col);
    return this.board[row]![col]!;
  }

  move(row: number, col: number): Status {
    const status = this.apply(row, col);
    this.redoStack = []; // a fresh move makes the old future invalid
    return status;
  }

  // L3
  undo(): boolean {
    const last = this.history.pop();
    if (!last) return false;
    this.board[last.row]![last.col] = null;
    this.redoStack.push(last);
    // Before the undone move the game was still running, otherwise the move couldn't have happened.
    this._status = 'playing';
    return true;
  }

  redo(): boolean {
    const next = this.redoStack.pop();
    if (!next) return false;
    this.apply(next.row, next.col);
    return true;
  }

  private apply(row: number, col: number): Status {
    if (this._status !== 'playing') throw new InvalidMoveError('game is over');
    this.checkBounds(row, col);
    if (this.board[row]![col] !== null) throw new InvalidMoveError('cell is taken');
    const p = this.currentPlayer;
    this.board[row]![col] = p;
    this.history.push({ row, col });

    for (const [dr, dc] of DIRECTIONS) {
      const count = 1 + this.countFrom(row, col, dr, dc, p) + this.countFrom(row, col, -dr, -dc, p);
      if (count >= this.k) {
        this._status = p;
        return p;
      }
    }
    if (this.history.length === this.rows * this.cols) this._status = 'draw';
    return this._status;
  }

  private countFrom(row: number, col: number, dr: number, dc: number, p: Player): number {
    let count = 0;
    let r = row + dr;
    let c = col + dc;
    while (count < this.k && r >= 0 && c >= 0 && r < this.rows && c < this.cols && this.board[r]![c] === p) {
      count++;
      r += dr;
      c += dc;
    }
    return count;
  }

  private checkBounds(row: number, col: number): void {
    if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || col < 0 || row >= this.rows || col >= this.cols) {
      throw new InvalidMoveError(`(${row}, ${col}) is off the board`);
    }
  }
}

// ---------------------------------------------------------------- L3: minimax AI

export interface BestMove {
  row: number;
  col: number;
  /** > 0: `player` forces a win, 0: draw with best play, < 0: `player` loses. Faster wins score higher. */
  score: number;
  /** Positions searched. Shows how much alpha-beta pruned. */
  nodes: number;
}

const LINES: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[0, 0], [0, 1], [0, 2]], [[1, 0], [1, 1], [1, 2]], [[2, 0], [2, 1], [2, 2]],
  [[0, 0], [1, 0], [2, 0]], [[0, 1], [1, 1], [2, 1]], [[0, 2], [1, 2], [2, 2]],
  [[0, 0], [1, 1], [2, 2]], [[0, 2], [1, 1], [2, 0]],
];

function winnerOf(b: Cell[][]): Player | null {
  for (const line of LINES) {
    const [a, m, z] = line.map(([r, c]) => b[r]![c]!);
    if (a && a === m && a === z) return a;
  }
  return null;
}

export function bestMove(board: Cell[][], player: Player): BestMove {
  if (board.length !== 3 || board.some((r) => r.length !== 3)) throw new RangeError('bestMove supports 3x3 boards only');
  if (winnerOf(board)) throw new InvalidMoveError('game is over');
  const b = board.map((r) => [...r]);
  if (b.every((r) => r.every((c) => c !== null))) throw new InvalidMoveError('game is over');

  let nodes = 0;
  // Score from `player`'s point of view. depth = moves made since the root.
  const search = (toMove: Player, depth: number, alpha: number, beta: number): number => {
    nodes++;
    const w = winnerOf(b);
    if (w) return w === player ? 10 - depth : depth - 10;
    let any = false;
    const maximizing = toMove === player;
    let best = maximizing ? -Infinity : Infinity;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (b[r]![c] !== null) continue;
        any = true;
        b[r]![c] = toMove;
        const s = search(other(toMove), depth + 1, alpha, beta);
        b[r]![c] = null;
        if (maximizing) {
          best = Math.max(best, s);
          alpha = Math.max(alpha, s);
        } else {
          best = Math.min(best, s);
          beta = Math.min(beta, s);
        }
        if (alpha >= beta) return best; // the opponent would never allow this branch
      }
    }
    return any ? best : 0; // full board, no winner: draw
  };

  let best: BestMove | null = null;
  let alpha = -Infinity;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      if (b[r]![c] !== null) continue;
      b[r]![c] = player;
      const s = search(other(player), 1, alpha, Infinity);
      b[r]![c] = null;
      // Strictly greater keeps the first best move in row-major order.
      if (!best || s > best.score) best = { row: r, col: c, score: s, nodes: 0 };
      alpha = Math.max(alpha, s);
    }
  }
  return { ...best!, nodes };
}
