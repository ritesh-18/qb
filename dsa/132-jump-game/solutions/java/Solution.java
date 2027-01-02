// L1, L2: greedy furthest reach: scan while i <= reach, extending reach = max(reach, i + nums[i]):
//         O(n) time, O(1) space.
// L3: BFS over indices i +/- arr[i] from start, looking for a zero: O(n).
import java.util.*;

class Solution {
    public int furthestReach(int[] nums) {
        if (nums.length == 0) throw new IllegalArgumentException("nums must not be empty");
        int last = nums.length - 1;
        long reach = 0;
        for (int i = 0; i <= reach && i <= last; i++) {
            reach = Math.max(reach, (long) i + nums[i]);
            if (reach >= last) return last;
        }
        return (int) reach;
    }

    public boolean canJump(int[] nums) {
        return furthestReach(nums) == nums.length - 1;
    }

    public boolean canReachZero(int[] arr, int start) {
        if (start < 0 || start >= arr.length) throw new IllegalArgumentException("start must be an index inside the array");
        boolean[] seen = new boolean[arr.length];
        int[] queue = new int[arr.length];
        int tail = 0;
        queue[tail++] = start;
        seen[start] = true;
        for (int head = 0; head < tail; head++) {
            int i = queue[head], step = arr[i];
            if (step == 0) return true;
            for (long j : new long[] {(long) i + step, (long) i - step}) {
                if (j >= 0 && j < arr.length && !seen[(int) j]) {
                    seen[(int) j] = true;
                    queue[tail++] = (int) j;
                }
            }
        }
        return false;
    }
}
