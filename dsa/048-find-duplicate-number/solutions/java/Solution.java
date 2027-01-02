// L1/L2 findDuplicate: treat i -> nums[i] as a linked list; the duplicate value is where the cycle
//   starts, so Floyd's algorithm finds it. O(n) time, O(1) space, no writes.
// L3 findAllDuplicates: use the array as its own counter (add n to slot v - 1 per value v), read the
//   counts, then restore the array. O(n) time, O(1) extra space.
import java.util.*;

class Solution {
    public int findDuplicate(int[] nums) {
        int slow = nums[0], fast = nums[nums[0]];
        while (slow != fast) {
            slow = nums[slow];
            fast = nums[nums[fast]];
        }
        slow = 0;
        while (slow != fast) {
            slow = nums[slow];
            fast = nums[fast];
        }
        return slow;
    }

    public int[] findAllDuplicates(int[] nums) {
        int n = nums.length;
        for (int i = 0; i < n; i++) {
            int v = (nums[i] - 1) % n + 1; // the original value, even if slot i was already bumped
            nums[v - 1] += n;
        }
        List<Integer> out = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            if (nums[i] > 2 * n) out.add(i + 1); // value i + 1 was seen twice
            nums[i] = (nums[i] - 1) % n + 1;     // restore
        }
        return out.stream().mapToInt(Integer::intValue).toArray();
    }
}
