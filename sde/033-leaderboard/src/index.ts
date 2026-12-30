// Write your solution here. The tests import from this file.
// Keep the exported names and signatures; change everything else freely.

export type Period = 'all' | 'day' | 'week'; // 'day' and 'week' are L3

export interface Entry {
  player: string;
  score: number;
  rank: number; // 1-based
}

export interface LeaderboardOptions {
  now?: () => number; // L2: clock used for tie breaking (default Date.now)
}

export class Leaderboard {
  constructor(options?: LeaderboardOptions) {
    throw new Error('TODO: implement Leaderboard');
  }

  get size(): number {
    throw new Error('TODO');
  }

  /** Adds points to the player's total and returns the new all-time total. */
  addScore(player: string, points: number): number {
    throw new Error('TODO');
  }

  score(player: string, period?: Period): number | undefined {
    throw new Error('TODO');
  }

  rank(player: string, period?: Period): number | undefined {
    throw new Error('TODO');
  }

  top(k: number, period?: Period): Entry[] {
    throw new Error('TODO');
  }

  // L2
  remove(player: string): boolean {
    throw new Error('TODO');
  }

  // L3
  around(player: string, n: number, period?: Period): Entry[] {
    throw new Error('TODO');
  }
}
