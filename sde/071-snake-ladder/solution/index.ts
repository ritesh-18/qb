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
  extraTurn: boolean;
  penalty: boolean;
}

export class Game {
  private readonly players: string[];
  private readonly dice: () => number;
  private readonly size: number;
  private readonly jumps = new Map<number, { to: number; kind: 'snake' | 'ladder' }>();
  private readonly diceCount: number;
  private readonly exactFinish: boolean;
  private readonly extraTurnOnSix: boolean;
  private readonly threeSixesPenalty: boolean;
  private readonly positions = new Map<string, number>();
  private readonly finished: string[] = [];
  private turn = 0; // index into players
  private sixStreak = 0;
  private streakStart = 0;

  constructor(opts: GameOptions) {
    if (opts.players.length < 2) throw new Error('need at least 2 players');
    if (new Set(opts.players).size !== opts.players.length) throw new Error('duplicate player names');
    this.size = opts.size ?? 100;
    if (!Number.isInteger(this.size) || this.size < 2) throw new RangeError('size must be >= 2');
    this.diceCount = opts.diceCount ?? 1;
    if (!Number.isInteger(this.diceCount) || this.diceCount < 1) throw new RangeError('diceCount must be >= 1');

    for (const [h, t] of Object.entries(opts.snakes ?? {})) this.addJump(Number(h), t, 'snake');
    for (const [b, t] of Object.entries(opts.ladders ?? {})) this.addJump(Number(b), t, 'ladder');
    for (const { to } of this.jumps.values()) {
      if (this.jumps.has(to)) throw new Error(`jump ends on square ${to}, where another starts (chain)`);
    }

    this.players = [...opts.players];
    this.dice = opts.dice;
    this.exactFinish = opts.exactFinish ?? false;
    this.extraTurnOnSix = opts.extraTurnOnSix ?? false;
    this.threeSixesPenalty = opts.threeSixesPenalty ?? false;
    for (const p of this.players) this.positions.set(p, 0);
  }

  get currentPlayer(): string | null {
    return this.isOver ? null : this.players[this.turn]!;
  }

  get winner(): string | null {
    return this.finished[0] ?? null;
  }

  get isOver(): boolean {
    return this.finished.length === this.players.length;
  }

  position(player: string): number {
    const p = this.positions.get(player);
    if (p === undefined) throw new Error(`unknown player ${player}`);
    return p;
  }

  rankings(): string[] {
    return [...this.finished];
  }

  play(): TurnResult {
    if (this.isOver) throw new Error('game over');
    const player = this.players[this.turn]!;
    const rolls = Array.from({ length: this.diceCount }, () => {
      const r = this.dice();
      if (!Number.isInteger(r) || r < 1 || r > 6) throw new RangeError(`dice returned ${r}`);
      return r;
    });
    const roll = rolls.reduce((a, b) => a + b, 0);
    const from = this.positions.get(player)!;
    const six = rolls.includes(6);
    const base = { player, rolls, roll, from };

    // Third six in a row: undo the whole streak and pass the turn.
    if (this.extraTurnOnSix && this.threeSixesPenalty && six && this.sixStreak === 2) {
      this.positions.set(player, this.streakStart);
      this.sixStreak = 0;
      this.advance();
      return { ...base, to: this.streakStart, event: null, won: false, extraTurn: false, penalty: true };
    }
    if (six && this.sixStreak === 0) this.streakStart = from;

    let to = from + roll;
    let event: TurnResult['event'] = null;
    if (to > this.size) to = this.exactFinish ? from : this.size;
    const jump = to !== from ? this.jumps.get(to) : undefined;
    if (jump) {
      to = jump.to;
      event = jump.kind;
    }
    this.positions.set(player, to);

    const won = to === this.size;
    if (won) {
      this.finished.push(player);
      const left = this.players.filter((p) => !this.finished.includes(p));
      if (left.length === 1) this.finished.push(left[0]!); // the last player takes last place
    }

    const extraTurn = this.extraTurnOnSix && six && !won;
    if (extraTurn) {
      this.sixStreak++;
    } else {
      this.sixStreak = 0;
      this.advance();
    }
    return { ...base, to, event, won, extraTurn, penalty: false };
  }

  private addJump(start: number, end: number, kind: 'snake' | 'ladder'): void {
    const inBoard = (n: number) => Number.isInteger(n) && n >= 1 && n < this.size;
    if (!inBoard(start)) throw new RangeError(`${kind} starts off the board at ${start}`);
    if (kind === 'snake' && !(inBoard(end) && end < start)) throw new RangeError(`snake ${start}→${end} must go down`);
    if (kind === 'ladder' && !(Number.isInteger(end) && end > start && end <= this.size)) {
      throw new RangeError(`ladder ${start}→${end} must go up`);
    }
    if (this.jumps.has(start)) throw new Error(`conflict: two jumps start at ${start}`);
    this.jumps.set(start, { to: end, kind });
  }

  private advance(): void {
    if (this.isOver) return;
    do {
      this.turn = (this.turn + 1) % this.players.length;
    } while (this.finished.includes(this.players[this.turn]!));
  }
}
