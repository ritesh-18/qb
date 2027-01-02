// L1, L2: "minimax" Dijkstra: a path costs its highest cell; best[cell] is the lowest such cost
//         from the start. O(N log N) for N cells.
// L3: Kruskal-style: sort neighbour steps by effort and union them cheapest first; the answer is
//     the effort of the step that first connects start and end. O(N log N).
import java.util.*;

class Solution {
    private static void validate(int[][] grid) {
        if (grid.length == 0 || grid[0].length == 0) throw new IllegalArgumentException("grid must have at least one cell");
        for (int[] row : grid) {
            if (row.length != grid[0].length) throw new IllegalArgumentException("grid rows must all have the same length");
        }
    }

    public int swimInWater(int[][] grid) {
        validate(grid);
        int rows = grid.length, cols = grid[0].length, target = rows * cols - 1;
        int[] best = new int[rows * cols];
        Arrays.fill(best, Integer.MAX_VALUE);
        PriorityQueue<int[]> heap = new PriorityQueue<>((a, b) -> Integer.compare(a[0], b[0])); // {time, cell}
        best[0] = grid[0][0];
        heap.add(new int[] {best[0], 0});
        int[] dr = {1, -1, 0, 0}, dc = {0, 0, 1, -1};
        while (!heap.isEmpty()) {
            int[] top = heap.poll();
            int t = top[0], cell = top[1];
            if (t > best[cell]) continue; // stale entry
            if (cell == target) return t;
            int r = cell / cols, c = cell % cols;
            for (int d = 0; d < 4; d++) {
                int nr = r + dr[d], nc = c + dc[d];
                if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
                int next = nr * cols + nc;
                int nt = Math.max(t, grid[nr][nc]);
                if (nt < best[next]) {
                    best[next] = nt;
                    heap.add(new int[] {nt, next});
                }
            }
        }
        return best[target];
    }

    public int minimumEffortPath(int[][] heights) {
        validate(heights);
        int rows = heights.length, cols = heights[0].length, total = rows * cols;
        if (total == 1) return 0;
        List<int[]> edges = new ArrayList<>(); // {effort, a, b}
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                int id = r * cols + c, h = heights[r][c];
                if (c + 1 < cols) edges.add(new int[] {Math.abs(h - heights[r][c + 1]), id, id + 1});
                if (r + 1 < rows) edges.add(new int[] {Math.abs(h - heights[r + 1][c]), id, id + cols});
            }
        }
        edges.sort((a, b) -> Integer.compare(a[0], b[0]));
        int[] parent = new int[total];
        for (int i = 0; i < total; i++) parent[i] = i;
        for (int[] e : edges) {
            int ra = find(parent, e[1]), rb = find(parent, e[2]);
            if (ra != rb) parent[ra] = rb;
            if (find(parent, 0) == find(parent, total - 1)) return e[0];
        }
        return 0;
    }

    private static int find(int[] parent, int x) {
        while (parent[x] != x) {
            parent[x] = parent[parent[x]]; // path halving
            x = parent[x];
        }
        return x;
    }
}
