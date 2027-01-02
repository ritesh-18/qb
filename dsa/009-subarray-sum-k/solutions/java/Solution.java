// All levels use prefix sums with a hash map: sum(i..j) = prefix[j+1] - prefix[i].
// L1/L2 subarraySum: count earlier prefixes equal to prefix - k, O(n).
// L2 longestSubarrayWithSum: remember the first index of each prefix value, O(n).
// L3 countSubarraysDivisibleBy: count equal prefix remainders mod k, O(n).
import java.util.*;

class Solution {
    public long subarraySum(int[] nums, int k) {
        Map<Long, Integer> seen = new HashMap<>();
        seen.put(0L, 1); // the empty prefix
        long prefix = 0, count = 0;
        for (int x : nums) {
            prefix += x;
            count += seen.getOrDefault(prefix - k, 0);
            seen.merge(prefix, 1, Integer::sum);
        }
        return count;
    }

    public int[] longestSubarrayWithSum(int[] nums, int k) {
        Map<Long, Integer> firstAt = new HashMap<>();
        firstAt.put(0L, -1); // prefix 0 "ends" before index 0
        long prefix = 0;
        int[] best = null;
        for (int j = 0; j < nums.length; j++) {
            prefix += nums[j];
            Integer i = firstAt.get(prefix - k);
            if (i != null) {
                int start = i + 1;
                // scanning j upwards, a later equal length has a larger start, so only '>' replaces
                if (best == null || j - start > best[1] - best[0]) best = new int[] { start, j };
            }
            firstAt.putIfAbsent(prefix, j);
        }
        return best;
    }

    public int countSubarraysDivisibleBy(int[] nums, int k) {
        if (k < 1) throw new IllegalArgumentException("k must be a positive integer, got " + k);
        Map<Integer, Integer> seen = new HashMap<>();
        seen.put(0, 1);
        int rem = 0, count = 0;
        for (int x : nums) {
            rem = (int) Math.floorMod((long) rem + x, (long) k); // floorMod keeps it in 0..k-1
            count += seen.getOrDefault(rem, 0);
            seen.merge(rem, 1, Integer::sum);
        }
        return count;
    }
}
