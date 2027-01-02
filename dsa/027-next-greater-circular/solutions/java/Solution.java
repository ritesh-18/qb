// L1/L2 nextGreaterCircular: monotonic stack of waiting indices, walking the array twice so the end
//   can see the start. O(n).
// L3 secondGreater: two decreasing stacks (waiting for the first / the second greater value);
//   indices move from the first to the second keeping their order. O(n).
import java.util.*;

class Solution {
    public long[] nextGreaterCircular(long[] nums) {
        int n = nums.length;
        long[] answer = new long[n];
        Arrays.fill(answer, -1);
        int[] stack = new int[n];
        int top = 0;
        for (int k = 0; k < 2 * n; k++) {
            int i = k % n;
            while (top > 0 && nums[stack[top - 1]] < nums[i]) answer[stack[--top]] = nums[i];
            if (k < n) stack[top++] = i; // on the second lap only resolve, never wait again
        }
        return answer;
    }

    public int[] secondGreater(int[] nums) {
        int n = nums.length;
        int[] answer = new int[n];
        Arrays.fill(answer, -1);
        int[] first = new int[n], second = new int[n], moved = new int[n];
        int f = 0, s = 0;
        for (int i = 0; i < n; i++) {
            int x = nums[i];
            while (s > 0 && nums[second[s - 1]] < x) answer[second[--s]] = x;
            // x is the first greater value for these; move them keeping their order.
            int m = 0;
            while (f > 0 && nums[first[f - 1]] < x) moved[m++] = first[--f];
            while (m > 0) second[s++] = moved[--m];
            first[f++] = i;
        }
        return answer;
    }
}
