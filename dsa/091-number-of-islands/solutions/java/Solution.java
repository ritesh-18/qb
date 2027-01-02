// L1, L2: iterative flood fill with an explicit stack, marking cells when pushed: O(rows * cols)
//         time and space, safe on huge single islands.
// L3: union-find (path compression + union by size) adding one land cell at a time:
//     O(k * alpha(rows * cols)) for k positions.
import java.util.*;

class Solution {
    public int numIslands(int[][] grid) {
        int rows = grid.length, cols = rows == 0 ? 0 : grid[0].length;
        if (rows == 0 || cols == 0) return 0;
        boolean[] seen = new boolean[rows * cols];
        int[] stack = new int[rows * cols];
        int islands = 0;
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                int start = r * cols + c;
                if (grid[r][c] != 1 || seen[start]) continue;
                islands++;
                int top = 0;
                stack[top++] = start;
                seen[start] = true; // mark when pushed, so nothing is pushed twice
                while (top > 0) {
                    int cell = stack[--top];
                    int cr = cell / cols, cc = cell % cols;
                    if (cr > 0) top = visit(grid, seen, stack, top, cr - 1, cc, cols);
                    if (cr + 1 < rows) top = visit(grid, seen, stack, top, cr + 1, cc, cols);
                    if (cc > 0) top = visit(grid, seen, stack, top, cr, cc - 1, cols);
                    if (cc + 1 < cols) top = visit(grid, seen, stack, top, cr, cc + 1, cols);
                }
            }
        }
        return islands;
    }

    private static int visit(int[][] grid, boolean[] seen, int[] stack, int top, int r, int c, int cols) {
        int idx = r * cols + c;
        if (grid[r][c] == 1 && !seen[idx]) {
            seen[idx] = true;
            stack[top++] = idx;
        }
        return top;
    }

    public int[] numIslandsII(int rows, int cols, int[][] positions) {
        int[] parent = new int[rows * cols];
        Arrays.fill(parent, -1); // -1 means water
        int[] size = new int[rows * cols];
        int[][] dirs = {{-1, 0}, {1, 0}, {0, -1}, {0, 1}};
        int islands = 0;
        int[] result = new int[positions.length];
        for (int p = 0; p < positions.length; p++) {
            int r = positions[p][0], c = positions[p][1];
            if (r < 0 || r >= rows || c < 0 || c >= cols) {
                throw new IllegalArgumentException("position [" + r + ", " + c + "] is outside a " + rows + " x " + cols + " grid");
            }
            int idx = r * cols + c;
            if (parent[idx] == -1) {
                parent[idx] = idx;
                size[idx] = 1;
                islands++;
                for (int[] d : dirs) {
                    int nr = r + d[0], nc = c + d[1];
                    if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                    int n = nr * cols + nc;
                    if (parent[n] == -1) continue;
                    int a = find(parent, idx), b = find(parent, n);
                    if (a == b) continue;
                    if (size[a] < size[b]) { int t = a; a = b; b = t; } // union by size
                    parent[b] = a;
                    size[a] += size[b];
                    islands--; // two islands became one
                }
            }
            result[p] = islands;
        }
        return result;
    }

    private static int find(int[] parent, int x) {
        int root = x;
        while (parent[root] != root) root = parent[root];
        while (parent[x] != root) { // path compression
            int next = parent[x];
            parent[x] = root;
            x = next;
        }
        return root;
    }
}
