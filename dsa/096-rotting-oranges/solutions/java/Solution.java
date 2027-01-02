// L1, L2: multi-source BFS from every rotten orange; the answer is the latest rot time, or -1 if a
//         fresh orange is never reached. O(rows * cols) time and space.
// L3: the same BFS returns the minute each cell rots (-1 for empty cells and unreachable oranges),
//     optionally spreading to the 8 neighbours.
import java.util.*;

class Solution {
    private static final int[][] STRAIGHT = {{-1, 0}, {1, 0}, {0, -1}, {0, 1}};
    private static final int[][] WITH_DIAGONALS = {{-1, 0}, {1, 0}, {0, -1}, {0, 1}, {-1, -1}, {-1, 1}, {1, -1}, {1, 1}};

    /** Minute each cell rots, row-major; -1 = never or empty. */
    private static int[] bfsTimes(int[][] grid, boolean diagonal) {
        int rows = grid.length, cols = rows == 0 ? 0 : grid[0].length;
        int[] time = new int[rows * cols];
        Arrays.fill(time, -1);
        int[] queue = new int[rows * cols];
        int tail = 0;
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                if (grid[r][c] == 2) {
                    time[r * cols + c] = 0;
                    queue[tail++] = r * cols + c;
                }
            }
        }
        int[][] dirs = diagonal ? WITH_DIAGONALS : STRAIGHT;
        for (int head = 0; head < tail; head++) {
            int cell = queue[head];
            int r = cell / cols, c = cell % cols;
            for (int[] d : dirs) {
                int nr = r + d[0], nc = c + d[1];
                if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                int n = nr * cols + nc;
                if (grid[nr][nc] == 1 && time[n] == -1) {
                    time[n] = time[cell] + 1;
                    queue[tail++] = n;
                }
            }
        }
        return time;
    }

    public int orangesRotting(int[][] grid) {
        int[] time = bfsTimes(grid, false);
        int cols = grid.length == 0 ? 0 : grid[0].length;
        int minutes = 0;
        for (int r = 0; r < grid.length; r++) {
            for (int c = 0; c < cols; c++) {
                if (grid[r][c] != 1) continue;
                int t = time[r * cols + c];
                if (t == -1) return -1; // a fresh orange no rotten one can reach
                minutes = Math.max(minutes, t);
            }
        }
        return minutes;
    }

    public int[][] rotTimeline(int[][] grid, RotOptions options) {
        boolean diagonal = options != null && Boolean.TRUE.equals(options.diagonal);
        int[] time = bfsTimes(grid, diagonal);
        int rows = grid.length, cols = rows == 0 ? 0 : grid[0].length;
        int[][] out = new int[rows][];
        for (int r = 0; r < rows; r++) out[r] = Arrays.copyOfRange(time, r * cols, r * cols + cols);
        return out;
    }
}
