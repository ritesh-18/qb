const MOD1 = 1_000_000_007;
const MOD2 = 998_244_353;
const BASE1 = 131;
const BASE2 = 137;

/**
 * Calls `visit(start, key)` for every window of length k, where `key` combines two polynomial hashes.
 * All arithmetic stays below 2^53, so plain numbers are exact.
 */
function forEachWindowHash(s: string, k: number, visit: (start: number, key: number) => void): void {
  let h1 = 0;
  let h2 = 0;
  let pow1 = 1; // BASE^(k-1) mod MOD, used to remove the outgoing character
  let pow2 = 1;
  for (let i = 0; i < k - 1; i++) {
    pow1 = (pow1 * BASE1) % MOD1;
    pow2 = (pow2 * BASE2) % MOD2;
  }
  for (let i = 0; i < s.length; i++) {
    if (i >= k) {
      const out = s.charCodeAt(i - k);
      h1 = (h1 - ((out * pow1) % MOD1) + MOD1) % MOD1;
      h2 = (h2 - ((out * pow2) % MOD2) + MOD2) % MOD2;
    }
    const c = s.charCodeAt(i);
    h1 = (h1 * BASE1 + c) % MOD1;
    h2 = (h2 * BASE2 + c) % MOD2;
    // Pack both hashes into one exact integer: 30 bits of h1, 22 bits of h2 (52 bits < 2^53).
    if (i >= k - 1) visit(i - k + 1, h1 * 4_194_304 + (h2 & 0x3fffff));
  }
}

function sameWindow(s: string, a: number, b: number, k: number): boolean {
  if (a === b) return true;
  for (let i = 0; i < k; i++) if (s.charCodeAt(a + i) !== s.charCodeAt(b + i)) return false;
  return true;
}

const CONFIRMED = -1; // this hash's string is already reported
const COLLIDED = -2; // two different strings share this hash: see `slow`

/**
 * Start index of one occurrence for every distinct length-k substring that occurs at least twice.
 * The first hash hit is checked character by character. After that, the hash is trusted: a 52-bit
 * key makes a false match astronomically unlikely, and a false match could only hide a result,
 * never invent one. Genuine collisions move to a slower exact path.
 */
function repeatedStarts(s: string, k: number): number[] {
  const first = new Map<number, number>(); // hash -> first start, CONFIRMED or COLLIDED
  const slow = new Map<number, { starts: number[]; confirmed: boolean[] }>();
  const out: number[] = [];
  forEachWindowHash(s, k, (i, key) => {
    const v = first.get(key);
    if (v === undefined) {
      first.set(key, i);
    } else if (v === CONFIRMED) {
      return;
    } else if (v >= 0) {
      if (sameWindow(s, v, i, k)) {
        out.push(v);
        first.set(key, CONFIRMED);
      } else {
        first.set(key, COLLIDED);
        slow.set(key, { starts: [v, i], confirmed: [false, false] });
      }
    } else {
      const entry = slow.get(key)!;
      for (let j = 0; j < entry.starts.length; j++) {
        if (sameWindow(s, entry.starts[j]!, i, k)) {
          if (!entry.confirmed[j]) {
            entry.confirmed[j] = true;
            out.push(entry.starts[j]!);
          }
          return;
        }
      }
      entry.starts.push(i);
      entry.confirmed.push(false);
    }
  });
  return out;
}

export function findRepeatedSubstrings(s: string, k: number): string[] {
  if (!Number.isInteger(k) || k < 1) throw new RangeError('k must be a positive integer');
  if (k > s.length) return [];
  return repeatedStarts(s, k)
    .map((i) => s.slice(i, i + k))
    .sort();
}

export function findRepeatedDnaSequences(s: string): string[] {
  return findRepeatedSubstrings(s, 10);
}

// L3
export function longestDupSubstring(s: string): string {
  // If some length works, every shorter length works too, so binary search the length.
  let lo = 1;
  let hi = s.length - 1;
  let best = '';
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const starts = repeatedStarts(s, mid);
    if (starts.length > 0) {
      best = s.slice(starts[0]!, starts[0]! + mid);
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return best;
}
