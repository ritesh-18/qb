// L1/L2 containsDuplicate, firstRepeated: hash set, O(n) time, O(n) space.
// L3 containsNearbyDuplicate: sliding-window set of the last k values, O(n).
// L3 containsNearbyAlmostDuplicate: buckets of width valueDiff + 1 over the window, O(n).
import java.util.*;

class Solution {
    public boolean containsDuplicate(int[] nums) {
        Set<Integer> seen = new HashSet<>();
        for (int x : nums) if (!seen.add(x)) return true;
        return false;
    }

    public Integer firstRepeated(int[] nums) {
        Set<Integer> seen = new HashSet<>();
        for (int x : nums) if (!seen.add(x)) return x;
        return null;
    }

    public boolean containsNearbyDuplicate(int[] nums, int k) {
        if (k <= 0) return false;
        Set<Integer> window = new HashSet<>();
        for (int i = 0; i < nums.length; i++) {
            if (!window.add(nums[i])) return true;
            if (window.size() > k) window.remove(nums[i - k]);
        }
        return false;
    }

    public boolean containsNearbyAlmostDuplicate(int[] nums, int indexDiff, int valueDiff) {
        if (indexDiff <= 0 || valueDiff < 0) return false;
        long width = (long) valueDiff + 1;
        Map<Long, Long> buckets = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            long x = nums[i];
            long b = Math.floorDiv(x, width); // floor, so negatives land in the right bucket
            if (buckets.containsKey(b)) return true;
            Long left = buckets.get(b - 1);
            if (left != null && x - left <= valueDiff) return true;
            Long right = buckets.get(b + 1);
            if (right != null && right - x <= valueDiff) return true;
            buckets.put(b, x);
            if (i >= indexDiff) buckets.remove(Math.floorDiv((long) nums[i - indexDiff], width));
        }
        return false;
    }
}
