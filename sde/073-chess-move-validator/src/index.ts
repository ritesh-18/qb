// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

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
  castling?: string; // L3
  enPassant?: string | null; // L3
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

export class Chess {
  constructor(rows: readonly string[] = START_POSITION, options: ChessOptions = {}) {
    throw new Error('TODO: implement Chess');
  }

  get turn(): Color {
    throw new Error('TODO');
  }

  pieceAt(square: string): Piece | null {
    throw new Error('TODO');
  }

  // L1
  isValidPieceMove(from: string, to: string): boolean {
    throw new Error('TODO');
  }

  // L2
  isAttacked(square: string, by: Color): boolean {
    throw new Error('TODO');
  }

  isInCheck(color: Color): boolean {
    throw new Error('TODO');
  }

  isLegalMove(from: string, to: string): boolean {
    throw new Error('TODO');
  }

  legalMoves(from: string): string[] {
    throw new Error('TODO');
  }

  // L3
  move(from: string, to: string, promotion: Promotion = 'q'): void {
    throw new Error('TODO');
  }

  status(): GameStatus {
    throw new Error('TODO');
  }
}
