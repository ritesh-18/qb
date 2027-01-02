// L1: backtracking with a used[] mask: O(n * n!) time and output.
// L2: next permutation in place: find the rightmost ascent, swap with the next larger suffix element,
//     reverse the suffix. O(n) time, O(1) space.
// L3: sort, then backtrack skipping a duplicate unless its equal left neighbour is already used,
//     so each distinct permutation is produced once, in lexicographic order: O(n * n!) worst case.
import java.util.*;

class Solution {
    public int[][] permute(int[] nums) {
        Set<Integer> seen = new HashSet<>();
        for (int x : nums) {
            if (!seen.add(x)) throw new IllegalArgumentException("permute: nums must be distinct (use permuteUnique for duplicates)");
        }
        List<int[]> out = new ArrayList<>();
        build(nums, false, new boolean[nums.length], new int[nums.length], 0, out);
        return out.toArray(new int[0][]);
    }

    public void nextPermutation(int[] nums) {
        int i = nums.length - 2;
        while (i >= 0 && nums[i] >= nums[i + 1]) i--;
        if (i >= 0) {
            int j = nums.length - 1;
            while (nums[j] <= nums[i]) j--;
            swap(nums, i, j);
        }
        for (int lo = i + 1, hi = nums.length - 1; lo < hi; lo++, hi--) swap(nums, lo, hi);
    }

    public int[][] permuteUnique(int[] nums) {
        int[] sorted = nums.clone();
        Arrays.sort(sorted);
        List<int[]> out = new ArrayList<>();
        build(sorted, true, new boolean[sorted.length], new int[sorted.length], 0, out);
        return out.toArray(new int[0][]);
    }

    private static void build(int[] a, boolean skipDuplicates, boolean[] used, int[] cur, int depth, List<int[]> out) {
        if (depth == a.length) {
            out.add(cur.clone());
            return;
        }
        for (int i = 0; i < a.length; i++) {
            if (used[i]) continue;
            if (skipDuplicates && i > 0 && a[i] == a[i - 1] && !used[i - 1]) continue;
            used[i] = true;
            cur[depth] = a[i];
            build(a, skipDuplicates, used, cur, depth + 1, out);
            used[i] = false;
        }
    }

    private static void swap(int[] a, int i, int j) {
        int t = a[i];
        a[i] = a[j];
        a[j] = t;
    }
}
