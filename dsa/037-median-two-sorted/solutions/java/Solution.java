// L1/L2 findMedianSortedArrays: binary search the split point in the shorter array so both left
//   halves together hold half the elements and every left value <= every right value. O(log min(m, n)).
// L3 kthOfTwoSorted: the same partition search with a left side of exactly k elements.
import java.util.*;

class Solution {
    public double findMedianSortedArrays(int[] a, int[] b) {
        if (a.length > b.length) return findMedianSortedArrays(b, a); // search the shorter array
        int m = a.length, n = b.length;
        if (m + n == 0) throw new IllegalArgumentException("both arrays are empty");
        int half = (m + n + 1) / 2; // size of the left half (gets the extra one if odd)
        int lo = 0, hi = m;
        while (lo <= hi) {
            int i = (lo + hi) >>> 1, j = half - i; // i from a, j from b
            long aLeft = i > 0 ? a[i - 1] : Long.MIN_VALUE;
            long aRight = i < m ? a[i] : Long.MAX_VALUE;
            long bLeft = j > 0 ? b[j - 1] : Long.MIN_VALUE;
            long bRight = j < n ? b[j] : Long.MAX_VALUE;
            if (aLeft <= bRight && bLeft <= aRight) {
                long leftMax = Math.max(aLeft, bLeft);
                if ((m + n) % 2 == 1) return leftMax;
                return (leftMax + Math.min(aRight, bRight)) / 2.0;
            }
            if (aLeft > bRight) hi = i - 1; // took too many from a
            else lo = i + 1;                // took too few from a
        }
        throw new IllegalStateException("unreachable: inputs must be sorted");
    }

    public int kthOfTwoSorted(int[] a, int[] b, int k) {
        if (a.length > b.length) return kthOfTwoSorted(b, a, k);
        int m = a.length, n = b.length;
        if (k < 1 || k > m + n) throw new IllegalArgumentException("k must be in 1.." + (m + n));
        int lo = Math.max(0, k - n), hi = Math.min(k, m); // take i from a and k - i from b
        while (lo <= hi) {
            int i = (lo + hi) >>> 1, j = k - i;
            long aLeft = i > 0 ? a[i - 1] : Long.MIN_VALUE;
            long aRight = i < m ? a[i] : Long.MAX_VALUE;
            long bLeft = j > 0 ? b[j - 1] : Long.MIN_VALUE;
            long bRight = j < n ? b[j] : Long.MAX_VALUE;
            if (aLeft <= bRight && bLeft <= aRight) return (int) Math.max(aLeft, bLeft);
            if (aLeft > bRight) hi = i - 1;
            else lo = i + 1;
        }
        throw new IllegalStateException("unreachable: inputs must be sorted");
    }
}
