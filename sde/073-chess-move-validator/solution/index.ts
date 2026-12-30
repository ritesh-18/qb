export type Color = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type Promotion = 'q' | 'r' | 'b' | 'n';
export type GameStatus = 'ongoing' | 'check' | 'checkmate' | 'stalemate';

export interface Piece {
  color: Color;
  type: PieceType;
}

export interface ChessOptions {
  turn?: Color;
  /** Any of 'KQkq', or '-' / '' for none. */
  castling?: string;
  /** The square a pawn just skipped over with a double push, e.g. 'e3'. */
  enPassant?: string | null;
}

export class IllegalMoveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'IllegalMoveError';
  }
}

export const START_POSITION: readonly string[] = [
  'rnbqkbnr',
  'pppppppp',
  '........',
  '........',
  '........',
  '........',
  'PPPPPPPP',
  'RNBQKBNR',
];

type Board = Array<Piece | null>; // index = rank * 8 + file, rank 0 is rank "1"

const KNIGHT: ReadonlyArray<readonly [number, number]> = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KING: ReadonlyArray<readonly [number, number]> = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const ROOK_DIRS: ReadonlyArray<readonly [number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const BISHOP_DIRS: ReadonlyArray<readonly [number, number]> = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

const opp = (c: Color): Color => (c === 'w' ? 'b' : 'w');
const fileOf = (i: number) => i % 8;
const rankOf = (i: number) => Math.floor(i / 8);
const idx = (file: number, rank: number) => rank * 8 + file;
const onBoard = (file: number, rank: number) => file >= 0 && file < 8 && rank >= 0 && rank < 8;
const nameOf = (i: number) => String.fromCharCode(97 + fileOf(i)) + String(rankOf(i) + 1);

function parseSquare(sq: string): number {
  if (typeof sq !== 'string' || !/^[a-h][1-8]$/.test(sq)) throw new RangeError(`bad square: ${sq}`);
  return idx(sq.charCodeAt(0) - 97, Number(sq[1]) - 1);
}

export class Chess {
  private board: Board;
  private _turn: Color;
  private castling: Set<string>;
  private ep: number | null;

  constructor(rows: readonly string[] = START_POSITION, options: ChessOptions = {}) {
    if (rows.length !== 8 || rows.some((r) => r.length !== 8 || !/^[.pnbrqkPNBRQK]{8}$/.test(r))) {
      throw new RangeError('rows must be 8 strings of 8 characters from ".pnbrqkPNBRQK"');
    }
    this.board = Array<Piece | null>(64).fill(null);
    rows.forEach((row, r) => {
      const rank = 7 - r; // rows[0] is rank 8
      [...row].forEach((ch, file) => {
        if (ch === '.') return;
        const lower = ch.toLowerCase() as PieceType;
        this.board[idx(file, rank)] = { color: ch === lower ? 'b' : 'w', type: lower };
      });
    });
    this._turn = options.turn ?? 'w';
    const rights = options.castling ?? (rows === START_POSITION ? 'KQkq' : '');
    this.castling = new Set([...rights].filter((c) => 'KQkq'.includes(c)));
    this.ep = options.enPassant ? parseSquare(options.enPassant) : null;
  }

  get turn(): Color {
    return this._turn;
  }

  pieceAt(square: string): Piece | null {
    const p = this.board[parseSquare(square)];
    return p ? { ...p } : null;
  }

  // ------------------------------------------------------------ L1

  /** Movement rules only: ignores whose turn it is, check, castling and en passant. */
  isValidPieceMove(from: string, to: string): boolean {
    return this.pieceMove(this.board, parseSquare(from), parseSquare(to));
  }

  private pieceMove(b: Board, from: number, to: number): boolean {
    const piece = b[from];
    if (!piece || from === to) return false;
    const target = b[to];
    if (target && target.color === piece.color) return false;
    const df = fileOf(to) - fileOf(from);
    const dr = rankOf(to) - rankOf(from);

    switch (piece.type) {
      case 'n':
        return (Math.abs(df) === 1 && Math.abs(dr) === 2) || (Math.abs(df) === 2 && Math.abs(dr) === 1);
      case 'k':
        return Math.abs(df) <= 1 && Math.abs(dr) <= 1;
      case 'r':
        return (df === 0 || dr === 0) && this.pathClear(b, from, to);
      case 'b':
        return Math.abs(df) === Math.abs(dr) && this.pathClear(b, from, to);
      case 'q':
        return (df === 0 || dr === 0 || Math.abs(df) === Math.abs(dr)) && this.pathClear(b, from, to);
      case 'p': {
        const dir = piece.color === 'w' ? 1 : -1;
        const startRank = piece.color === 'w' ? 1 : 6;
        if (df === 0 && !target) {
          if (dr === dir) return true;
          if (dr === 2 * dir && rankOf(from) === startRank) return !b[idx(fileOf(from), rankOf(from) + dir)];
          return false;
        }
        return Math.abs(df) === 1 && dr === dir && !!target; // diagonal capture
      }
    }
  }

  /** Every square strictly between from and to is empty (from/to on one line). */
  private pathClear(b: Board, from: number, to: number): boolean {
    const sf = Math.sign(fileOf(to) - fileOf(from));
    const sr = Math.sign(rankOf(to) - rankOf(from));
    let f = fileOf(from) + sf;
    let r = rankOf(from) + sr;
    while (idx(f, r) !== to) {
      if (b[idx(f, r)]) return false;
      f += sf;
      r += sr;
    }
    return true;
  }

  // ------------------------------------------------------------ L2

  isAttacked(square: string, by: Color): boolean {
    return this.attacked(this.board, parseSquare(square), by);
  }

  /** Look outwards from the square for each kind of attacker. */
  private attacked(b: Board, sq: number, by: Color): boolean {
    const f = fileOf(sq);
    const r = rankOf(sq);
    const is = (file: number, rank: number, types: string) => {
      if (!onBoard(file, rank)) return false;
      const p = b[idx(file, rank)];
      return !!p && p.color === by && types.includes(p.type);
    };
    const pawnRank = by === 'w' ? r - 1 : r + 1; // a white pawn attacks upwards
    if (is(f - 1, pawnRank, 'p') || is(f + 1, pawnRank, 'p')) return true;
    if (KNIGHT.some(([df, dr]) => is(f + df, r + dr, 'n'))) return true;
    if (KING.some(([df, dr]) => is(f + df, r + dr, 'k'))) return true;
    const slide = (dirs: typeof ROOK_DIRS, types: string) =>
      dirs.some(([df, dr]) => {
        let x = f + df;
        let y = r + dr;
        while (onBoard(x, y)) {
          const p = b[idx(x, y)];
          if (p) return p.color === by && types.includes(p.type);
          x += df;
          y += dr;
        }
        return false;
      });
    return slide(ROOK_DIRS, 'rq') || slide(BISHOP_DIRS, 'bq');
  }

  isInCheck(color: Color): boolean {
    const king = this.board.findIndex((p) => p?.type === 'k' && p.color === color);
    return king >= 0 && this.attacked(this.board, king, opp(color));
  }

  isLegalMove(from: string, to: string): boolean {
    return this.legal(parseSquare(from), parseSquare(to));
  }

  legalMoves(from: string): string[] {
    const f = parseSquare(from);
    const out: string[] = [];
    for (let t = 0; t < 64; t++) if (this.legal(f, t)) out.push(nameOf(t));
    return out.sort();
  }

  private legal(from: number, to: number): boolean {
    const piece = this.board[from];
    if (!piece || piece.color !== this._turn) return false;
    if (this.isCastle(from, to)) return this.canCastle(from, to);
    if (!this.pieceMove(this.board, from, to) && !this.isEnPassant(from, to)) return false;
    // Try the move on a copy and make sure our own king is not attacked afterwards.
    const after = this.applyTo([...this.board], from, to, 'q');
    const king = after.findIndex((p) => p?.type === 'k' && p.color === piece.color);
    return king < 0 || !this.attacked(after, king, opp(piece.color));
  }

  // ------------------------------------------------------------ L3

  private isCastle(from: number, to: number): boolean {
    const p = this.board[from];
    return p?.type === 'k' && rankOf(from) === rankOf(to) && Math.abs(fileOf(to) - fileOf(from)) === 2;
  }

  private canCastle(from: number, to: number): boolean {
    const color = this.board[from]!.color;
    const rank = color === 'w' ? 0 : 7;
    if (from !== idx(4, rank)) return false;
    const kingSide = fileOf(to) === 6;
    const right = kingSide ? 'K' : 'Q';
    if (!this.castling.has(color === 'w' ? right : right.toLowerCase())) return false;
    const rook = this.board[idx(kingSide ? 7 : 0, rank)];
    if (rook?.type !== 'r' || rook.color !== color) return false;
    const between = kingSide ? [5, 6] : [1, 2, 3];
    if (between.some((f) => this.board[idx(f, rank)])) return false;
    // The king may not castle out of, through, or into check.
    const kingPath = kingSide ? [4, 5, 6] : [4, 3, 2];
    return kingPath.every((f) => !this.attacked(this.board, idx(f, rank), opp(color)));
  }

  private isEnPassant(from: number, to: number): boolean {
    const p = this.board[from];
    if (p?.type !== 'p' || this.ep === null || to !== this.ep) return false;
    const dir = p.color === 'w' ? 1 : -1;
    return Math.abs(fileOf(to) - fileOf(from)) === 1 && rankOf(to) - rankOf(from) === dir;
  }

  /** Moves a piece on `b`, including the side effects of castling, en passant and promotion. */
  private applyTo(b: Board, from: number, to: number, promotion: Promotion): Board {
    const piece = b[from]!;
    if (this.isEnPassant(from, to)) b[idx(fileOf(to), rankOf(from))] = null; // the captured pawn is beside us
    if (this.isCastle(from, to)) {
      const rank = rankOf(from);
      const kingSide = fileOf(to) === 6;
      b[idx(kingSide ? 5 : 3, rank)] = b[idx(kingSide ? 7 : 0, rank)]!;
      b[idx(kingSide ? 7 : 0, rank)] = null;
    }
    b[to] = piece;
    b[from] = null;
    const lastRank = piece.color === 'w' ? 7 : 0;
    if (piece.type === 'p' && rankOf(to) === lastRank) b[to] = { color: piece.color, type: promotion };
    return b;
  }

  move(from: string, to: string, promotion: Promotion = 'q'): void {
    const f = parseSquare(from);
    const t = parseSquare(to);
    if (!['q', 'r', 'b', 'n'].includes(promotion)) throw new RangeError(`bad promotion piece: ${promotion}`);
    if (!this.legal(f, t)) throw new IllegalMoveError(`illegal move ${from}-${to}`);
    const piece = this.board[f]!;
    const nextEp =
      piece.type === 'p' && Math.abs(rankOf(t) - rankOf(f)) === 2 ? idx(fileOf(f), (rankOf(f) + rankOf(t)) / 2) : null;

    this.board = this.applyTo([...this.board], f, t, promotion);

    // Castling rights: lost when the king moves, or a rook leaves or is captured on its corner.
    if (piece.type === 'k') {
      if (piece.color === 'w') { this.castling.delete('K'); this.castling.delete('Q'); }
      else { this.castling.delete('k'); this.castling.delete('q'); }
    }
    const corners: Record<number, string> = { 0: 'Q', 7: 'K', 56: 'q', 63: 'k' };
    for (const sq of [f, t]) {
      const right = corners[sq];
      if (right) this.castling.delete(right);
    }

    this.ep = nextEp;
    this._turn = opp(this._turn);
  }

  status(): GameStatus {
    const inCheck = this.isInCheck(this._turn);
    let hasMove = false;
    outer: for (let f = 0; f < 64; f++) {
      if (this.board[f]?.color !== this._turn) continue;
      for (let t = 0; t < 64; t++) {
        if (this.legal(f, t)) {
          hasMove = true;
          break outer;
        }
      }
    }
    if (!hasMove) return inCheck ? 'checkmate' : 'stalemate';
    return inCheck ? 'check' : 'ongoing';
  }
}
