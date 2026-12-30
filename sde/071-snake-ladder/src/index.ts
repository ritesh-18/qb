// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export interface GameOptions {
  players: string[];
  dice: () => number; // returns 1..6; inject a scripted or seeded dice in tests
  size?: number; // last square, default 100
  snakes?: Record<number, number>; // head → tail
  ladders?: Record<number, number>; // bottom → top
  diceCount?: number; // L2, default 1
  exactFinish?: boolean; // L3: overshooting the last square means you don't move
  extraTurnOnSix?: boolean; // L3: any die showing 6 gives another turn
  threeSixesPenalty?: boolean; // L3: third six in a row sends you back and ends your turn
}

export interface TurnResult {
  player: string;
  rolls: number[];
  roll: number; // sum of rolls
  from: number;
  to: number;
  event: 'snake' | 'ladder' | null;
  won: boolean;
  extraTurn: boolean; // L3
  penalty: boolean; // L3
}

export class Game {
  constructor(opts: GameOptions) {
    throw new Error('TODO: implement Game');
  }

  get currentPlayer(): string | null {
    throw new Error('TODO');
  }

  get winner(): string | null {
    throw new Error('TODO');
  }

  get isOver(): boolean {
    throw new Error('TODO');
  }

  position(player: string): number {
    throw new Error('TODO');
  }

  play(): TurnResult {
    throw new Error('TODO');
  }

  // L2
  rankings(): string[] {
    throw new Error('TODO');
  }
}
