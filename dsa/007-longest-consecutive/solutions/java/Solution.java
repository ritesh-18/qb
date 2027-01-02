// L1/L2 longestConsecutive, longestConsecutiveRun: hash set; only start walking at the first value
//   of a run, so every value is visited O(1) times: O(n).
// L3 ConsecutiveTracker: boundary map (run length stored at both ends of each run), add O(1), longest O(1).
import java.util.*;

class Solution {
    public int longestConsecutive(int[] nums) {
        long[] best = bestRun(nums);
        return best == null ? 0 : (int) best[1];
    }

    public int[] longestConsecutiveRun(int[] nums) {
        long[] best = bestRun(nums);
        if (best == null) return new int[0];
        int[] out = new int[(int) best[1]];
        for (int i = 0; i < out.length; i++) out[i] = (int) (best[0] + i);
        return out;
    }

    /** [start, length] of the longest run (smallest start on ties), or null if empty. */
    private static long[] bestRun(int[] nums) {
        Set<Long> set = new HashSet<>();
        for (int x : nums) set.add((long) x);
        long[] best = null;
        for (long x : set) { // iterate the set, not the array, so duplicates don't repeat a walk
            if (set.contains(x - 1)) continue;
            long len = 1;
            while (set.contains(x + len)) len++;
            if (best == null || len > best[1] || (len == best[1] && x < best[0])) best = new long[] { x, len };
        }
        return best;
    }
}

class ConsecutiveTracker {
    private final Map<Long, Integer> runLength = new HashMap<>();
    private int best = 0;

    public ConsecutiveTracker() {
    }

    public void add(int v) {
        long x = v;
        if (runLength.containsKey(x)) return;
        int left = runLength.getOrDefault(x - 1, 0);  // run ending at x - 1
        int right = runLength.getOrDefault(x + 1, 0); // run starting at x + 1
        int len = left + 1 + right;
        runLength.put(x, len);
        runLength.put(x - left, len);  // new left end
        runLength.put(x + right, len); // new right end
        best = Math.max(best, len);
    }

    public int longest() {
        return best;
    }
}
