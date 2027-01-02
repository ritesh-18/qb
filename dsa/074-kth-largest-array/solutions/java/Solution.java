// All levels: quickselect with a random pivot and a three-way (Dutch national flag) partition,
// largest first, on a copy of the input. O(n) average time.
// L2 kthLargestDistinct: quickselect over the distinct values. L3 kLargest: quickselect to k - 1,
// then sort just those k values descending: O(n + k log k).
import java.util.*;
import java.util.concurrent.ThreadLocalRandom;

class Solution {
    private static void checkInt(long k, long min, long max) {
        if (k < min || k > max) throw new IllegalArgumentException("k must be an integer from " + min + " to " + max);
    }

    /** Afterwards a[target] holds its value in largest-first order; before it >=, after it <=. */
    private static void quickselect(int[] a, int target) {
        int lo = 0, hi = a.length - 1;
        ThreadLocalRandom rnd = ThreadLocalRandom.current();
        while (lo < hi) {
            int pivot = a[lo + rnd.nextInt(hi - lo + 1)];
            // a[lo..gt-1] > pivot, a[gt..lt] == pivot, a[lt+1..hi] < pivot
            int gt = lo, i = lo, lt = hi;
            while (i <= lt) {
                int v = a[i];
                if (v > pivot) { a[i++] = a[gt]; a[gt++] = v; }
                else if (v < pivot) { a[i] = a[lt]; a[lt--] = v; }
                else i++;
            }
            if (target < gt) hi = gt - 1;
            else if (target > lt) lo = lt + 1;
            else return; // inside the block equal to the pivot
        }
    }

    public int findKthLargest(int[] nums, int k) {
        checkInt(k, 1, nums.length);
        int[] a = nums.clone();
        quickselect(a, k - 1);
        return a[k - 1];
    }

    public Integer kthLargestDistinct(int[] nums, int k) {
        checkInt(k, 1, Long.MAX_VALUE);
        int[] distinct = Arrays.stream(nums).distinct().toArray();
        if (distinct.length < k) return null;
        quickselect(distinct, k - 1);
        return distinct[k - 1];
    }

    public int[] kLargest(int[] nums, int k) {
        checkInt(k, 0, nums.length);
        if (k == 0) return new int[0];
        int[] a = nums.clone();
        quickselect(a, k - 1); // a[0..k-1] are the k largest, in no particular order
        int[] top = Arrays.copyOf(a, k);
        Arrays.sort(top);
        for (int i = 0, j = k - 1; i < j; i++, j--) { int t = top[i]; top[i] = top[j]; top[j] = t; }
        return top;
    }
}
