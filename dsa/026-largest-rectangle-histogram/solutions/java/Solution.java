// L1/L2 largestRectangleArea: monotonic stack of increasing bars; when a shorter bar arrives, pop and
//   measure each taller bar's widest rectangle. A height-0 sentinel flushes the stack. O(n).
// L3 maximalRectangle: per row, build column heights of consecutive 1s and reuse the histogram
//   routine. O(rows * cols).
import java.util.*;

class Solution {
    public long largestRectangleArea(int[] heights) {
        int n = heights.length;
        int[] stack = new int[n + 1];
        int top = 0;
        long best = 0;
        for (int i = 0; i <= n; i++) {
            int h = i == n ? 0 : heights[i];
            while (top > 0 && heights[stack[top - 1]] >= h) {
                int height = heights[stack[--top]];
                int left = top == 0 ? -1 : stack[top - 1]; // first shorter bar on the left
                best = Math.max(best, (long) height * (i - left - 1));
            }
            stack[top++] = i;
        }
        return best;
    }

    public int maximalRectangle(int[][] grid) {
        if (grid.length == 0) return 0;
        int cols = grid[0].length;
        int[] heights = new int[cols]; // consecutive 1s ending at the current row
        long best = 0;
        for (int[] row : grid) {
            if (row.length != cols) throw new IllegalArgumentException("grid rows must all have the same length");
            for (int c = 0; c < cols; c++) heights[c] = row[c] == 1 ? heights[c] + 1 : 0;
            best = Math.max(best, largestRectangleArea(heights));
        }
        return (int) best;
    }
}
