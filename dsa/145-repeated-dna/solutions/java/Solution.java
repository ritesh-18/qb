// L1, L2: Rabin-Karp: a rolling double polynomial hash of every length-k window in O(n); the first
//         repeat of each hash is verified character by character, genuine collisions fall back to
//         exact comparison. O(n) expected (plus O(k) per reported substring), output sorted.
// L3: binary search on the length (a duplicate of length L implies one of length L - 1), checking
//     each length with the same routine: O(n log n) expected.
import java.util.*;

class Solution {
    private static final long MOD1 = 1_000_000_007L, MOD2 = 998_244_353L;
    private static final long BASE1 = 131, BASE2 = 137;

    private static boolean sameWindow(String s, int a, int b, int k) {
        return a == b || s.regionMatches(a, s, b, k);
    }

    /** Start of one occurrence for every distinct length-k substring that occurs at least twice. */
    private static List<Integer> repeatedStarts(String s, int k) {
        long pow1 = 1, pow2 = 1; // BASE^(k-1), to remove the outgoing character
        for (int i = 0; i < k - 1; i++) {
            pow1 = pow1 * BASE1 % MOD1;
            pow2 = pow2 * BASE2 % MOD2;
        }
        Map<Long, List<Integer>> seen = new HashMap<>(); // hash -> distinct starts with that hash
        Map<Long, Set<Integer>> reported = new HashMap<>();
        List<Integer> out = new ArrayList<>();
        long h1 = 0, h2 = 0;
        for (int i = 0; i < s.length(); i++) {
            if (i >= k) {
                long gone = s.charAt(i - k);
                h1 = (h1 - gone * pow1 % MOD1 + MOD1) % MOD1;
                h2 = (h2 - gone * pow2 % MOD2 + MOD2) % MOD2;
            }
            h1 = (h1 * BASE1 + s.charAt(i)) % MOD1;
            h2 = (h2 * BASE2 + s.charAt(i)) % MOD2;
            if (i < k - 1) continue;
            int start = i - k + 1;
            long key = (h1 << 32) | h2;
            List<Integer> starts = seen.get(key);
            if (starts == null) {
                seen.put(key, new ArrayList<>(List.of(start)));
                continue;
            }
            if (starts.size() == 1 && reported.containsKey(key)) continue; // already confirmed: trust the 62-bit hash
            boolean matched = false;
            for (int first : starts) {
                if (sameWindow(s, first, start, k)) {
                    if (reported.computeIfAbsent(key, x -> new HashSet<>()).add(first)) out.add(first);
                    matched = true;
                    break;
                }
            }
            if (!matched) starts.add(start); // a genuine hash collision: keep both, compare exactly
        }
        return out;
    }

    public String[] findRepeatedSubstrings(String s, int k) {
        if (k < 1) throw new IllegalArgumentException("k must be a positive integer");
        if (k > s.length()) return new String[0];
        List<Integer> starts = repeatedStarts(s, k);
        String[] out = new String[starts.size()];
        for (int i = 0; i < out.length; i++) out[i] = s.substring(starts.get(i), starts.get(i) + k);
        Arrays.sort(out);
        return out;
    }

    public String[] findRepeatedDnaSequences(String s) {
        return findRepeatedSubstrings(s, 10);
    }

    public String longestDupSubstring(String s) {
        int lo = 1, hi = s.length() - 1;
        String best = "";
        while (lo <= hi) {
            int mid = (lo + hi) >>> 1;
            List<Integer> starts = repeatedStarts(s, mid);
            if (!starts.isEmpty()) {
                best = s.substring(starts.get(0), starts.get(0) + mid);
                lo = mid + 1;
            } else {
                hi = mid - 1;
            }
        }
        return best;
    }
}
