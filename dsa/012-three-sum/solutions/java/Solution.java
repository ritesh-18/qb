// L1/L2 threeSum: sort a copy, fix the smallest value, two pointers on the rest, skipping
//   duplicates, O(n^2) time.
// L2 threeSumClosest: the same scan, tracking the closest sum, O(n^2).
// L3 kSum: recurse from k-sum down to a two-pointer 2-sum, with pruning, O(n^(k-1)).
import java.util.*;

class Solution {
    public int[][] threeSum(int[] nums) {
        int[] a = nums.clone();
        Arrays.sort(a);
        int n = a.length;
        List<int[]> result = new ArrayList<>();
        for (int i = 0; i < n - 2; i++) {
            int first = a[i];
            if (first > 0) break; // everything to the right is positive too
            if (i > 0 && first == a[i - 1]) continue; // same first value, same triplets
            int lo = i + 1, hi = n - 1;
            while (lo < hi) {
                long sum = (long) first + a[lo] + a[hi];
                if (sum < 0) lo++;
                else if (sum > 0) hi--;
                else {
                    result.add(new int[] { first, a[lo], a[hi] });
                    lo++;
                    hi--;
                    while (lo < hi && a[lo] == a[lo - 1]) lo++; // skip duplicate seconds
                }
            }
        }
        return result.toArray(new int[0][]);
    }

    public int threeSumClosest(int[] nums, int target) {
        if (nums.length < 3) throw new IllegalArgumentException("need at least 3 numbers");
        int[] a = nums.clone();
        Arrays.sort(a);
        long best = (long) a[0] + a[1] + a[2];
        for (int i = 0; i < a.length - 2; i++) {
            int lo = i + 1, hi = a.length - 1;
            while (lo < hi) {
                long sum = (long) a[i] + a[lo] + a[hi];
                if (Math.abs(sum - target) < Math.abs(best - target)) best = sum;
                if (sum < target) lo++;
                else if (sum > target) hi--;
                else return (int) sum; // can't get closer than exact
            }
        }
        return (int) best;
    }

    public int[][] kSum(int[] nums, int k, long target) {
        if (k < 2) throw new IllegalArgumentException("k must be an integer >= 2");
        int[] a = nums.clone();
        Arrays.sort(a);
        List<int[]> result = new ArrayList<>();
        kSumFrom(a, 0, k, target, new int[k], 0, result);
        return result.toArray(new int[0][]);
    }

    /** Appends every k-tuple from a[start..] summing to target, after the prefix chosen[0..depth). */
    private static void kSumFrom(int[] a, int start, int k, long target, int[] chosen, int depth, List<int[]> out) {
        int n = a.length;
        if (n - start < k) return;
        if (k == 2) {
            int lo = start, hi = n - 1;
            while (lo < hi) {
                long sum = (long) a[lo] + a[hi];
                if (sum < target) lo++;
                else if (sum > target) hi--;
                else {
                    int[] t = Arrays.copyOf(chosen, depth + 2);
                    t[depth] = a[lo];
                    t[depth + 1] = a[hi];
                    out.add(t);
                    lo++;
                    hi--;
                    while (lo < hi && a[lo] == a[lo - 1]) lo++;
                }
            }
            return;
        }
        for (int i = start; i <= n - k; i++) {
            long v = a[i];
            if (i > start && a[i] == a[i - 1]) continue;
            if (v * k > target) break;                       // smallest possible sum is too big
            if (v + (long) a[n - 1] * (k - 1) < target) continue; // largest possible sum is too small
            chosen[depth] = a[i];
            kSumFrom(a, i + 1, k - 1, target - v, chosen, depth + 1, out);
        }
    }
}
