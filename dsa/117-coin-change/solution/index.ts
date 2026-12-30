// Reference solution for 117 · Coin Change.

function validate(coins: number[], amount: number): number[] {
  if (!Number.isInteger(amount) || amount < 0) throw new RangeError('amount must be a non-negative integer');
  for (const c of coins) {
    if (!Number.isInteger(c) || c < 1) throw new RangeError('coins must be positive integers');
  }
  return [...new Set(coins)];
}

// min[a] = fewest coins that make amount a (Infinity if impossible).
function minTable(coins: number[], amount: number): Float64Array {
  const min = new Float64Array(amount + 1).fill(Infinity);
  min[0] = 0;
  for (let a = 1; a <= amount; a++) {
    let best = Infinity;
    for (const c of coins) {
      if (c <= a) {
        const v = min[a - c]! + 1;
        if (v < best) best = v;
      }
    }
    min[a] = best;
  }
  return min;
}

// L1 + L2
export function coinChange(coins: number[], amount: number): number {
  const unique = validate(coins, amount);
  const best = minTable(unique, amount)[amount]!;
  return best === Infinity ? -1 : best;
}

// L3: the coins themselves, largest first, or null if impossible.
export function coinChangePlan(coins: number[], amount: number): number[] | null {
  const unique = validate(coins, amount);
  const min = minTable(unique, amount);
  if (min[amount] === Infinity) return null;
  const plan: number[] = [];
  let a = amount;
  while (a > 0) {
    // Any coin that leads to a state one coin cheaper is part of some optimal plan.
    for (const c of unique) {
      if (c <= a && min[a - c]! === min[a]! - 1) {
        plan.push(c);
        a -= c;
        break;
      }
    }
  }
  return plan.sort((x, y) => y - x);
}

// L3: number of combinations (order does not matter). Coins on the outer loop.
export function countCombinations(coins: number[], amount: number): number {
  const unique = validate(coins, amount);
  const ways = new Float64Array(amount + 1);
  ways[0] = 1;
  for (const c of unique) {
    for (let a = c; a <= amount; a++) ways[a] = ways[a]! + ways[a - c]!;
  }
  return ways[amount]!;
}
