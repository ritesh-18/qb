// L1, L2, L3 length: patience sorting: tails[k] = smallest tail of an increasing subsequence of
//         length k + 1, updated by binary search. O(n log n) time, O(n) space.
// L3: the same, with parent links from each element to the tail it extended, to rebuild one LIS;
//     countLIS is the O(n^2) DP of (length, count) ending at each index.
import java.util.*;

class Solution {
    private static int lowerBound(int[] tails, int len, int x) {
        int lo = 0, hi = len;
        while (lo < hi) {
            int mid = (lo + hi) >>> 1;
            if (tails[mid] < x) lo = mid + 1;
            else hi = mid;
        }
        return lo;
    }

    public int lengthOfLIS(int[] nums) {
        int[] tails = new int[nums.length];
        int len = 0;
        for (int x : nums) {
            int k = lowerBound(tails, len, x);
            tails[k] = x;
            if (k == len) len++;
        }
        return len;
    }

    public int[] longestIncreasingSubsequence(int[] nums) {
        int n = nums.length;
        int[] tailIdx = new int[n]; // index into nums of the tail for each length
        int[] tailVal = new int[n];
        int[] parent = new int[n];
        Arrays.fill(parent, -1);
        int len = 0;
        for (int i = 0; i < n; i++) {
            int k = lowerBound(tailVal, len, nums[i]);
            if (k > 0) parent[i] = tailIdx[k - 1];
            tailIdx[k] = i;
            tailVal[k] = nums[i];
            if (k == len) len++;
        }
        int[] out = new int[len];
        int cur = len > 0 ? tailIdx[len - 1] : -1;
        for (int k = len - 1; k >= 0; k--) {
            out[k] = nums[cur];
            cur = parent[cur];
        }
        return out;
    }

    public long countLIS(int[] nums) {
        int n = nums.length;
        if (n == 0) return 0;
        int[] len = new int[n];  // LIS length ending at i
        long[] cnt = new long[n]; // number of such subsequences
        Arrays.fill(len, 1);
        Arrays.fill(cnt, 1);
        int best = 0;
        for (int i = 0; i < n; i++) {
            for (int j = 0; j < i; j++) {
                if (nums[j] >= nums[i]) continue;
                if (len[j] + 1 > len[i]) {
                    len[i] = len[j] + 1;
                    cnt[i] = cnt[j];
                } else if (len[j] + 1 == len[i]) {
                    cnt[i] += cnt[j];
                }
            }
            best = Math.max(best, len[i]);
        }
        long total = 0;
        for (int i = 0; i < n; i++) if (len[i] == best) total += cnt[i];
        return total;
    }
}
