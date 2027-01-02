// L1, L2: sort the candidates, precompute canMake[i][r] ("can r be formed from sorted[i..]?"),
//         then backtrack in lexicographic order, never entering a dead branch and stopping after
//         `limit` combinations. O(n * target) for the table plus O(total output size).
// L3: combinationSum4 counts ordered sequences with a 1-D DP over the target, mod 1e9+7: O(n * target).
import java.util.*;

class Solution {
    private static final int MOD = 1_000_000_007;

    private static void assertCandidates(int[] candidates) {
        Set<Integer> seen = new HashSet<>();
        for (int c : candidates) {
            if (c <= 0) throw new IllegalArgumentException("candidate " + c + " must be a positive integer");
            if (!seen.add(c)) throw new IllegalArgumentException("candidates must be distinct");
        }
    }

    private static void assertTarget(int target) {
        if (target < 0) throw new IllegalArgumentException("target must be a non-negative integer");
    }

    public int[][] combinationSum(int[] candidates, int target, int limit) {
        assertCandidates(candidates);
        assertTarget(target);
        if (limit < 0) throw new IllegalArgumentException("limit must be a non-negative integer or Infinity");
        int[] sorted = candidates.clone();
        Arrays.sort(sorted);
        int n = sorted.length;
        boolean[][] canMake = new boolean[n + 1][target + 1];
        canMake[n][0] = true;
        for (int i = n - 1; i >= 0; i--) {
            int c = sorted[i];
            for (int r = 0; r <= target; r++) {
                canMake[i][r] = canMake[i + 1][r] || (r >= c && canMake[i][r - c]); // skip c, or use c (again)
            }
        }
        List<int[]> out = new ArrayList<>();
        if (limit == 0 || !canMake[0][target]) return new int[0][];
        build(sorted, canMake, 0, target, limit, new ArrayList<>(), out);
        return out.toArray(new int[0][]);
    }

    private void build(int[] sorted, boolean[][] canMake, int start, int remaining, int limit,
                       List<Integer> cur, List<int[]> out) {
        if (remaining == 0) {
            out.add(cur.stream().mapToInt(Integer::intValue).toArray());
            return;
        }
        for (int j = start; j < sorted.length && out.size() < limit; j++) {
            int c = sorted[j];
            if (c > remaining) break;                  // sorted: nothing after this fits either
            if (!canMake[j][remaining - c]) continue;  // dead branch: skip it without entering
            cur.add(c);
            build(sorted, canMake, j, remaining - c, limit, cur, out); // j again: reuse allowed
            cur.remove(cur.size() - 1);
        }
    }

    public int combinationSum4(int[] nums, int target) {
        assertCandidates(nums);
        assertTarget(target);
        int[] ways = new int[target + 1];
        ways[0] = 1;
        for (int t = 1; t <= target; t++) {
            long sum = 0;
            for (int c : nums) {
                if (c <= t) sum += ways[t - c];
            }
            ways[t] = (int) (sum % MOD);
        }
        return ways[target];
    }
}
