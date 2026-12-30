export const MOD = 1_000_000_007;

function validate(amount: number, coins: number[]): number[] {
  if (!Number.isInteger(amount) || amount < 0) throw new RangeError('amount must be a non-negative integer');
  for (const c of coins) {
    if (!Number.isInteger(c) || c <= 0) throw new RangeError('coins must be positive integers');
  }
  return [...new Set(coins)]; // the same coin listed twice is still one coin type
}

// L1: exact counts (the answer is guaranteed to fit).
export function change(amount: number, coins: number[]): number {
  const types = validate(amount, coins);
  const ways = new Array<number>(amount + 1).fill(0);
  ways[0] = 1;
  // Coins in the OUTER loop: each combination is built in coin order exactly once.
  for (const coin of types) {
    for (let x = coin; x <= amount; x++) ways[x] = ways[x]! + ways[x - coin]!;
  }
  return ways[amount]!;
}

// L2: modulo MOD, large amounts.
export function changeMod(amount: number, coins: number[]): number {
  const types = validate(amount, coins);
  const ways = new Int32Array(amount + 1);
  ways[0] = 1;
  for (const coin of types) {
    for (let x = coin; x <= amount; x++) {
      const v = ways[x]! + ways[x - coin]!;
      ways[x] = v >= MOD ? v - MOD : v;
    }
  }
  return ways[amount]!;
}

// L3: coin i may be used at most counts[i] times.
export function changeBounded(amount: number, coins: number[], counts: number[]): number {
  if (coins.length !== counts.length) throw new RangeError('coins and counts must have the same length');
  if (validate(amount, coins).length !== coins.length) throw new RangeError('coins must be distinct');
  for (const k of counts) {
    if (!Number.isInteger(k) || k < 0) throw new RangeError('counts must be non-negative integers');
  }
  let prev = new Int32Array(amount + 1);
  let next = new Int32Array(amount + 1);
  prev[0] = 1;
  for (let i = 0; i < coins.length; i++) {
    const coin = coins[i]!;
    const limit = counts[i]!;
    const span = (limit + 1) * coin; // using limit + 1 coins is not allowed
    // next[x] = prev[x] + prev[x - coin] + ... + prev[x - limit*coin]
    //         = next[x - coin] + prev[x] - prev[x - span]
    for (let x = 0; x <= amount; x++) {
      let v = prev[x]!;
      if (x >= coin) v += next[x - coin]!;
      if (x >= span) v -= prev[x - span]!;
      v %= MOD;
      if (v < 0) v += MOD;
      next[x] = v;
    }
    [prev, next] = [next, prev];
  }
  return prev[amount]!;
}

// L3: sequences where order matters (1+2 and 2+1 are different).
export function countOrdered(amount: number, coins: number[]): number {
  const types = validate(amount, coins);
  const ways = new Int32Array(amount + 1);
  ways[0] = 1;
  // Amount in the OUTER loop: the last coin can be any type, so orders are counted.
  for (let x = 1; x <= amount; x++) {
    let v = 0;
    for (const coin of types) if (coin <= x) v = (v + ways[x - coin]!) % MOD;
    ways[x] = v;
  }
  return ways[amount]!;
}
