// L1, L2: label every island with an iterative flood fill and record its area: O(rows * cols).
// L3: after labelling, try flipping each water cell: 1 + the areas of its distinct neighbouring
//     islands (at most 4 ids to de-duplicate). O(rows * cols) time and space.
import java.util.*;

class Solution {
    /** label[cell] = island id (1, 2, ...) or 0 for water; area.get(id) = island size. */
    private static int[] labelIslands(int[][] grid, List<Integer> area) {
        int rows = grid.length, cols = rows == 0 ? 0 : grid[0].length;
        int[] label = new int[rows * cols];
        int[] stack = new int[rows * cols];
        area.add(0); // id 0 is water
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                int start = r * cols + c;
                if (grid[r][c] != 1 || label[start] != 0) continue;
                int id = area.size();
                int size = 0, top = 0;
                stack[top++] = start;
                label[start] = id;
                while (top > 0) {
                    int cell = stack[--top];
                    size++;
                    int cr = cell / cols, cc = cell % cols;
                    int[][] next = {{cr - 1, cc}, {cr + 1, cc}, {cr, cc - 1}, {cr, cc + 1}};
                    for (int[] p : next) {
                        if (p[0] < 0 || p[0] >= rows || p[1] < 0 || p[1] >= cols) continue;
                        int n = p[0] * cols + p[1];
                        if (grid[p[0]][p[1]] == 1 && label[n] == 0) {
                            label[n] = id;
                            stack[top++] = n;
                        }
                    }
                }
                area.add(size);
            }
        }
        return label;
    }

    public int maxAreaOfIsland(int[][] grid) {
        List<Integer> area = new ArrayList<>();
        labelIslands(grid, area);
        int best = 0;
        for (int a : area) best = Math.max(best, a);
        return best;
    }

    public int largestIslandWithOneFlip(int[][] grid) {
        List<Integer> area = new ArrayList<>();
        int[] label = labelIslands(grid, area);
        int rows = grid.length, cols = rows == 0 ? 0 : grid[0].length;
        int best = 0;
        for (int a : area) best = Math.max(best, a); // flipping nothing is allowed
        int[] seen = new int[4];
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                if (grid[r][c] == 1) continue;
                int count = 0, total = 1;
                int[][] next = {{r - 1, c}, {r + 1, c}, {r, c - 1}, {r, c + 1}};
                for (int[] p : next) {
                    if (p[0] < 0 || p[0] >= rows || p[1] < 0 || p[1] >= cols) continue;
                    int id = label[p[0] * cols + p[1]];
                    if (id == 0) continue;
                    boolean dup = false;
                    for (int k = 0; k < count; k++) dup |= seen[k] == id;
                    if (!dup) {
                        seen[count++] = id;
                        total += area.get(id);
                    }
                }
                best = Math.max(best, total);
            }
        }
        return best;
    }
}
