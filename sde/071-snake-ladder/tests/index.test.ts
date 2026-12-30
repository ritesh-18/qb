import { describe, it, expect } from 'vitest';
import { Game } from '../src/index';

/** Dice that returns the given values in order, and fails loudly if the test runs out. */
function scripted(...values: number[]) {
  let i = 0;
  return () => {
    if (i >= values.length) throw new Error('scripted dice ran out');
    return values[i++]!;
  };
}

function playAll(g: Game, turns: number) {
  return Array.from({ length: turns }, () => g.play());
}

describe('L1 · board, players, injected dice', () => {
  it('players take turns and move by their roll', () => {
    const g = new Game({ players: ['asha', 'ravi'], dice: scripted(3, 4, 2) });
    expect(g.currentPlayer).toBe('asha');
    expect(g.play()).toMatchObject({ player: 'asha', rolls: [3], roll: 3, from: 0, to: 3, event: null, won: false });
    expect(g.play()).toMatchObject({ player: 'ravi', from: 0, to: 4 });
    expect(g.play()).toMatchObject({ player: 'asha', from: 3, to: 5 });
    expect(g.position('ravi')).toBe(4);
  });

  it('ladders lift you up and snakes bring you down', () => {
    const g = new Game({ players: ['a', 'b'], dice: scripted(4, 2, 3, 5), snakes: { 17: 7 }, ladders: { 4: 14 } });
    expect(g.play()).toMatchObject({ player: 'a', to: 14, event: 'ladder' });
    g.play();
    expect(g.play()).toMatchObject({ player: 'a', from: 14, to: 7, event: 'snake' });
  });

  it('reaching or passing the last square wins and ends a 2-player game', () => {
    const g = new Game({ players: ['a', 'b'], size: 10, dice: scripted(6, 1, 6) });
    g.play();
    g.play();
    expect(g.play()).toMatchObject({ player: 'a', from: 6, to: 10, won: true });
    expect(g.winner).toBe('a');
    expect(g.isOver).toBe(true);
    expect(g.currentPlayer).toBeNull();
    expect(() => g.play()).toThrow(/game over/);
  });

  it('a ladder to the last square wins', () => {
    const g = new Game({ players: ['a', 'b'], size: 20, ladders: { 5: 20 }, dice: scripted(5) });
    expect(g.play()).toMatchObject({ to: 20, event: 'ladder', won: true });
  });

  it('validates the board, players and dice', () => {
    const dice = scripted(1);
    expect(() => new Game({ players: ['a'], dice })).toThrow(/2 players/);
    expect(() => new Game({ players: ['a', 'a'], dice })).toThrow(/duplicate/);
    expect(() => new Game({ players: ['a', 'b'], dice, snakes: { 10: 20 } })).toThrow(RangeError);
    expect(() => new Game({ players: ['a', 'b'], dice, snakes: { 100: 5 } })).toThrow(RangeError);
    expect(() => new Game({ players: ['a', 'b'], dice, ladders: { 30: 10 } })).toThrow(RangeError);
    expect(() => new Game({ players: ['a', 'b'], dice, snakes: { 30: 10 }, ladders: { 30: 40 } })).toThrow(/conflict/);
    expect(() => new Game({ players: ['a', 'b'], dice, snakes: { 30: 10 }, ladders: { 10: 25 } })).toThrow(/chain/);
    const bad = new Game({ players: ['a', 'b'], dice: () => 7 });
    expect(() => bad.play()).toThrow(RangeError);
  });
});

describe('L2 · several dice and finishing order', () => {
  it('rolls several dice and moves by the sum', () => {
    const g = new Game({ players: ['a', 'b'], diceCount: 2, dice: scripted(3, 5) });
    expect(g.play()).toMatchObject({ rolls: [3, 5], roll: 8, to: 8 });
  });

  it('keeps playing after the first winner, skipping finished players', () => {
    const g = new Game({ players: ['a', 'b', 'c'], size: 10, dice: scripted(6, 1, 1, 4, 3, 2, 6) });
    playAll(g, 3); // a 6, b 1, c 1
    expect(g.play()).toMatchObject({ player: 'a', to: 10, won: true });
    expect(g.winner).toBe('a');
    expect(g.isOver).toBe(false);
    expect(g.currentPlayer).toBe('b');
    expect(g.play()).toMatchObject({ player: 'b', to: 4 });
    expect(g.play()).toMatchObject({ player: 'c', to: 3 });
    expect(g.play()).toMatchObject({ player: 'b', to: 10, won: true }); // a is skipped
    expect(g.isOver).toBe(true);
    expect(g.rankings()).toEqual(['a', 'b', 'c']);
  });

  it('rankings are empty until someone finishes', () => {
    const g = new Game({ players: ['a', 'b', 'c'], dice: scripted(2, 2, 2) });
    playAll(g, 3);
    expect(g.rankings()).toEqual([]);
    expect(g.winner).toBeNull();
  });

  it('position() rejects unknown players', () => {
    const g = new Game({ players: ['a', 'b'], dice: scripted() });
    expect(g.position('a')).toBe(0);
    expect(() => g.position('zed')).toThrow(/unknown player/);
  });

  it('a seeded random dice gives a reproducible game', () => {
    // Park-Miller "minimal standard" generator: small, seeded, and exact in floating point.
    const seeded = (seed: number) => () => {
      seed = (seed * 48271) % 2147483647;
      return (seed % 6) + 1;
    };
    const run = () => {
      const g = new Game({ players: ['a', 'b', 'c'], dice: seeded(42), snakes: { 99: 2, 50: 11 }, ladders: { 3: 60 } });
      while (!g.isOver) g.play();
      return g.rankings();
    };
    const first = run();
    expect(first).toHaveLength(3);
    expect(run()).toEqual(first);
  });
});

describe('L3 · house rules', () => {
  it('exact finish: overshooting means you stay put', () => {
    const g = new Game({ players: ['a', 'b'], size: 10, exactFinish: true, dice: scripted(6, 1, 6, 1, 4) });
    playAll(g, 2);
    expect(g.play()).toMatchObject({ player: 'a', from: 6, to: 6, won: false });
    g.play();
    expect(g.play()).toMatchObject({ player: 'a', to: 10, won: true });
  });

  it('a six gives an extra turn', () => {
    const g = new Game({ players: ['a', 'b'], extraTurnOnSix: true, dice: scripted(6, 2, 3) });
    expect(g.play()).toMatchObject({ player: 'a', to: 6, extraTurn: true });
    expect(g.play()).toMatchObject({ player: 'a', to: 8, extraTurn: false });
    expect(g.play()).toMatchObject({ player: 'b', to: 3 });
  });

  it('three sixes in a row undo the streak and pass the turn', () => {
    const g = new Game({ players: ['a', 'b'], extraTurnOnSix: true, threeSixesPenalty: true, dice: scripted(3, 1, 6, 6, 6, 2) });
    playAll(g, 2); // a at 3, b at 1
    expect(g.play()).toMatchObject({ player: 'a', to: 9, extraTurn: true });
    expect(g.play()).toMatchObject({ player: 'a', to: 15, extraTurn: true });
    expect(g.play()).toMatchObject({ player: 'a', from: 15, to: 3, penalty: true, extraTurn: false });
    expect(g.play()).toMatchObject({ player: 'b', to: 3 });
  });

  it('without the penalty rule, sixes just keep coming', () => {
    const g = new Game({ players: ['a', 'b'], extraTurnOnSix: true, dice: scripted(6, 6, 6, 1) });
    const turns = playAll(g, 4);
    expect(turns.map((t) => t.player)).toEqual(['a', 'a', 'a', 'a']);
    expect(g.position('a')).toBe(19);
    expect(g.currentPlayer).toBe('b');
  });

  it('a six that wins gives no extra turn', () => {
    const g = new Game({ players: ['a', 'b', 'c'], size: 10, extraTurnOnSix: true, dice: scripted(4, 1, 1, 6, 2) });
    playAll(g, 3);
    expect(g.play()).toMatchObject({ player: 'a', won: true, extraTurn: false });
    expect(g.play()).toMatchObject({ player: 'b' });
  });
});
