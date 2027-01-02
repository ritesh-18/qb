// L1/L2 majorityElement: Boyer-Moore voting, then a verification pass, O(n) time, O(1) space.
// L3 majorityElementsK: Misra-Gries with k-1 counters, then verify the survivors, O(n·k) time, O(k) space.
import java.util.*;

class Solution {
    public Integer majorityElement(int[] nums) {
        Integer candidate = boyerMooreCandidate(nums);
        if (candidate == null) return null;
        // The candidate is only guaranteed correct IF a majority exists, so count it.
        int count = 0;
        for (int x : nums) if (x == candidate) count++;
        return 2L * count > nums.length ? candidate : null;
    }

    public Integer boyerMooreCandidate(int[] nums) {
        Integer candidate = null;
        int count = 0;
        for (int x : nums) {
            if (count == 0) {
                candidate = x;
                count = 1;
            } else if (x == candidate) count++;
            else count--;
        }
        return candidate;
    }

    public int[] majorityElementsK(int[] nums, int k) {
        if (k < 2) throw new IllegalArgumentException("k must be an integer >= 2, got " + k);
        Map<Integer, Integer> counters = new HashMap<>();
        for (int x : nums) {
            Integer c = counters.get(x);
            if (c != null) counters.put(x, c + 1);
            else if (counters.size() < k - 1) counters.put(x, 1);
            else {
                // no free slot: cancel k distinct values at once
                Iterator<Map.Entry<Integer, Integer>> it = counters.entrySet().iterator();
                while (it.hasNext()) {
                    Map.Entry<Integer, Integer> e = it.next();
                    if (e.getValue() == 1) it.remove();
                    else e.setValue(e.getValue() - 1);
                }
            }
        }
        // The survivors are only candidates: count them exactly.
        Map<Integer, Integer> actual = new HashMap<>();
        for (int y : counters.keySet()) actual.put(y, 0);
        for (int x : nums) actual.computeIfPresent(x, (key, c) -> c + 1);
        return actual.entrySet().stream()
                .filter(e -> (long) e.getValue() * k > nums.length)
                .mapToInt(Map.Entry::getKey)
                .sorted()
                .toArray();
    }
}
