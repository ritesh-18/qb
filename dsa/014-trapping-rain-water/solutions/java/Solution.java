// L1/L2 trap: two pointers; process the side whose running max is lower, since its water level
//   is already decided. O(n) time, O(1) space.
// L3 trapRainWater2D: min-heap seeded with the border; always expand the lowest wall cell,
//   neighbours fill up to that level. O(rc log(rc)).
import java.util.*;

class Solution {
    public long trap(int[] heights) {
        int i = 0, j = heights.length - 1;
        int leftMax = 0, rightMax = 0;
        long water = 0;
        while (i < j) {
            if (heights[i] < heights[j]) {
                if (heights[i] >= leftMax) leftMax = heights[i];
                else water += leftMax - heights[i];
                i++;
            } else {
                if (heights[j] >= rightMax) rightMax = heights[j];
                else water += rightMax - heights[j];
                j--;
            }
        }
        return water;
    }

    public int trapRainWater2D(int[][] grid) {
        int rows = grid.length;
        if (rows == 0) return 0;
        int cols = grid[0].length;
        for (int[] row : grid)
            if (row.length != cols) throw new IllegalArgumentException("all rows must have the same length");
        if (rows < 3 || cols < 3) return 0;

        // heap entries: {level, cell index}
        PriorityQueue<int[]> heap = new PriorityQueue<>((a, b) -> Integer.compare(a[0], b[0]));
        boolean[] visited = new boolean[rows * cols];
        for (int r = 0; r < rows; r++)
            for (int c = 0; c < cols; c++)
                if (r == 0 || c == 0 || r == rows - 1 || c == cols - 1) {
                    visited[r * cols + c] = true;
                    heap.add(new int[] { grid[r][c], r * cols + c });
                }

        int[] dr = { 1, -1, 0, 0 }, dc = { 0, 0, 1, -1 };
        long water = 0;
        while (!heap.isEmpty()) {
            int[] top = heap.poll();
            int level = top[0], r = top[1] / cols, c = top[1] % cols;
            for (int d = 0; d < 4; d++) {
                int nr = r + dr[d], nc = c + dc[d];
                if (nr < 0 || nc < 0 || nr >= rows || nc >= cols || visited[nr * cols + nc]) continue;
                visited[nr * cols + nc] = true;
                int h = grid[nr][nc];
                if (h < level) water += level - h;
                heap.add(new int[] { Math.max(h, level), nr * cols + nc });
            }
        }
        return (int) water;
    }
}
