// L1, L2: reverse BFS uphill from each ocean's edges; a cell drains to an ocean iff that BFS
//         reaches it. Cells reached by both oceans are the answer, in row-major order. O(rows * cols).
// L3: the same, generalised to any list of oceans, each a set of edges: O(oceans * rows * cols).
import java.util.*;

class Solution {
    private static final Set<String> EDGES = Set.of("top", "bottom", "left", "right");

    public int[][] pacificAtlantic(int[][] heights) {
        return drainsToAll(heights, new String[][] {{"top", "left"}, {"bottom", "right"}});
    }

    public int[][] drainsToAll(int[][] heights, String[][] oceans) {
        if (oceans.length == 0) throw new IllegalArgumentException("at least one ocean is required");
        for (String[] ocean : oceans) {
            if (ocean.length == 0) throw new IllegalArgumentException("an ocean needs at least one edge");
            for (String e : ocean) {
                if (!EDGES.contains(e)) throw new IllegalArgumentException("unknown edge: " + e);
            }
        }
        int rows = heights.length, cols = rows == 0 ? 0 : heights[0].length;
        if (rows == 0 || cols == 0) return new int[0][];
        int cells = rows * cols;
        int[] reachedBy = new int[cells]; // how many oceans each cell drains into
        boolean[] seen = new boolean[cells];
        int[] queue = new int[cells];
        for (String[] ocean : oceans) {
            Arrays.fill(seen, false);
            int tail = 0;
            for (String e : ocean) {
                for (int i = 0; i < (e.equals("top") || e.equals("bottom") ? cols : rows); i++) {
                    int idx = switch (e) {
                        case "top" -> i;
                        case "bottom" -> (rows - 1) * cols + i;
                        case "left" -> i * cols;
                        default -> i * cols + cols - 1;
                    };
                    if (!seen[idx]) {
                        seen[idx] = true;
                        queue[tail++] = idx;
                    }
                }
            }
            for (int head = 0; head < tail; head++) {
                int cell = queue[head];
                int r = cell / cols, c = cell % cols;
                int here = heights[r][c];
                int[] next = {r > 0 ? cell - cols : -1, r + 1 < rows ? cell + cols : -1,
                              c > 0 ? cell - 1 : -1, c + 1 < cols ? cell + 1 : -1};
                for (int n : next) {
                    if (n >= 0 && !seen[n] && heights[n / cols][n % cols] >= here) {
                        seen[n] = true;
                        queue[tail++] = n;
                    }
                }
            }
            for (int i = 0; i < cells; i++) if (seen[i]) reachedBy[i]++;
        }
        List<int[]> result = new ArrayList<>();
        for (int i = 0; i < cells; i++) {
            if (reachedBy[i] == oceans.length) result.add(new int[] {i / cols, i % cols});
        }
        return result.toArray(new int[0][]);
    }
}
