// All levels: two pointers from the widest container, always moving the shorter side inwards
// (the shorter line can't do better with any narrower partner). O(n) time, O(1) space.
import java.util.*;

class Solution {
    public long maxArea(int[] heights) {
        int i = 0, j = heights.length - 1;
        long best = 0;
        while (i < j) {
            best = Math.max(best, (long) Math.min(heights[i], heights[j]) * (j - i));
            if (heights[i] < heights[j]) i++; else j--;
        }
        return best;
    }

    public int[] maxAreaPair(int[] heights) {
        if (heights.length < 2) return null;
        int i = 0, j = heights.length - 1;
        long best = -1;
        int[] pair = { 0, 1 };
        while (i < j) {
            long area = (long) Math.min(heights[i], heights[j]) * (j - i);
            if (area > best) {
                best = area;
                pair = new int[] { i, j };
            }
            if (heights[i] < heights[j]) i++; else j--;
        }
        return pair;
    }

    public int maxAreaPositioned(int[] xs, int[] heights) {
        if (xs.length != heights.length) throw new IllegalArgumentException("xs and heights must have the same length");
        for (int k = 1; k < xs.length; k++)
            if (xs[k] <= xs[k - 1]) throw new IllegalArgumentException("xs must be strictly increasing");
        int i = 0, j = heights.length - 1;
        long best = 0;
        while (i < j) {
            best = Math.max(best, (long) Math.min(heights[i], heights[j]) * ((long) xs[j] - xs[i]));
            if (heights[i] < heights[j]) i++; else j--;
        }
        return (int) best;
    }
}
