export interface TradeOptions {
  fee?: number; // paid once per completed trade (on the sell)
  cooldown?: number; // days you must wait after a sell before the next buy
}

export type Trade = [buyDay: number, sellDay: number];

function readOptions(opts: TradeOptions | undefined): { fee: number; cooldown: number } {
  const fee = opts?.fee ?? 0;
  const cooldown = opts?.cooldown ?? 1;
  if (!Number.isFinite(fee) || fee < 0) throw new RangeError('fee must be a non-negative number');
  if (!Number.isInteger(cooldown) || cooldown < 0) throw new RangeError('cooldown must be a non-negative integer');
  return { fee, cooldown };
}

// Fills the two state arrays:
//   hold[i] = best profit at the end of day i while owning a share
//   free[i] = best profit at the end of day i while owning nothing
function runStates(prices: number[], fee: number, cooldown: number) {
  const n = prices.length;
  const hold = new Float64Array(n);
  const free = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const p = prices[i]!;
    // A buy today needs the last sell to be on day i - cooldown - 1 or earlier.
    const before = i - cooldown - 1 >= 0 ? free[i - cooldown - 1]! : 0;
    hold[i] = i === 0 ? -p : Math.max(hold[i - 1]!, before - p);
    free[i] = i === 0 ? 0 : Math.max(free[i - 1]!, hold[i - 1]! + p - fee);
  }
  return { hold, free };
}

// L1
export function maxProfitCooldown(prices: number[]): number {
  // Three rolling states, O(1) memory: held, sold today, resting.
  let held = -Infinity;
  let sold = 0;
  let rest = 0;
  for (const p of prices) {
    const prevSold = sold;
    sold = held + p;
    held = Math.max(held, rest - p);
    rest = Math.max(rest, prevSold);
  }
  return Math.max(sold, rest);
}

// L2
export function maxProfitGeneral(prices: number[], opts?: TradeOptions): number {
  const { fee, cooldown } = readOptions(opts);
  if (prices.length === 0) return 0;
  const { free } = runStates(prices, fee, cooldown);
  return free[prices.length - 1]!;
}

// L3
export function bestTrades(prices: number[], opts?: TradeOptions): Trade[] {
  const { fee, cooldown } = readOptions(opts);
  const n = prices.length;
  if (n === 0) return [];
  const { hold, free } = runStates(prices, fee, cooldown);

  // Walk backwards, asking at each day which branch of the max produced the value.
  const trades: Trade[] = [];
  let i = n - 1;
  let holding = false;
  let sellDay = -1;
  while (i >= 0) {
    if (!holding) {
      if (i === 0) break;
      if (free[i] === free[i - 1]) i--;
      else {
        sellDay = i; // sold on day i, so we were holding at the end of day i - 1
        holding = true;
        i--;
      }
    } else {
      if (i > 0 && hold[i] === hold[i - 1]) i--;
      else {
        trades.push([i, sellDay]); // bought on day i
        holding = false;
        i = i - cooldown - 1;
      }
    }
  }
  return trades.reverse();
}
