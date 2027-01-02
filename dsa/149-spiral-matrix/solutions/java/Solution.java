// L1: peel the matrix layer by layer with four shrinking bounds: O(rows * cols).
// L2: binary search the ring containing step k (cells before ring L = rows*cols - (rows-2L)(cols-2L)),
//     then locate k on that ring's four sides: O(log min(rows, cols)).
// L3: walk the grid writing 1..rows*cols, turning right whenever the next cell is outside or filled.
import java.util.*;

class Solution {
    public int[] spiralOrder(int[][] matrix) {
        int rows = matrix.length;
        if (rows == 0) return new int[0];
        int cols = matrix[0].length;
        for (int[] row : matrix) {
            if (row.length != cols) throw new IllegalArgumentException("rows must all have the same length");
        }
        int[] out = new int[rows * cols];
        int k = 0, top = 0, bottom = rows - 1, left = 0, right = cols - 1;
        while (top <= bottom && left <= right) {
            for (int c = left; c <= right; c++) out[k++] = matrix[top][c];
            top++;
            for (int r = top; r <= bottom; r++) out[k++] = matrix[r][right];
            right--;
            if (top <= bottom) {
                for (int c = right; c >= left; c--) out[k++] = matrix[bottom][c];
                bottom--;
            }
            if (left <= right) {
                for (int r = bottom; r >= top; r--) out[k++] = matrix[r][left];
                left++;
            }
        }
        return out;
    }

    /** Cells visited before reaching ring `layer`. */
    private static long cellsBefore(long rows, long cols, long layer) {
        return rows * cols - (rows - 2 * layer) * (cols - 2 * layer);
    }

    public int[] spiralCellAt(int rows, int cols, long k) {
        if (rows < 1) throw new IllegalArgumentException("rows must be a positive integer");
        if (cols < 1) throw new IllegalArgumentException("cols must be a positive integer");
        if (k < 0 || k >= (long) rows * cols) throw new IllegalArgumentException("k out of range");
        int lo = 0, hi = (Math.min(rows, cols) + 1) / 2 - 1;
        while (lo < hi) {
            int mid = (lo + hi + 1) >>> 1;
            if (cellsBefore(rows, cols, mid) <= k) lo = mid;
            else hi = mid - 1;
        }
        int layer = lo;
        long o = k - cellsBefore(rows, cols, layer);
        int h = rows - 2 * layer, w = cols - 2 * layer;
        if (h == 1) return new int[] {layer, (int) (layer + o)};
        if (w == 1) return new int[] {(int) (layer + o), layer};
        if (o < w) return new int[] {layer, (int) (layer + o)};                           // top row, left to right
        o -= w;
        if (o < h - 1) return new int[] {(int) (layer + 1 + o), layer + w - 1};            // right column, down
        o -= h - 1;
        if (o < w - 1) return new int[] {layer + h - 1, (int) (layer + w - 2 - o)};        // bottom row, right to left
        o -= w - 1;
        return new int[] {(int) (layer + h - 2 - o), layer};                              // left column, up
    }

    public int[][] generateSpiral(int rows, int cols) {
        if (rows < 0 || cols < 0) throw new IllegalArgumentException("rows and cols must be non-negative integers");
        if (rows == 0 || cols == 0) return new int[0][];
        int[][] out = new int[rows][cols];
        int[] dr = {0, 1, 0, -1}, dc = {1, 0, -1, 0};
        int r = 0, c = 0, d = 0;
        for (int v = 1; v <= rows * cols; v++) {
            out[r][c] = v;
            int nr = r + dr[d], nc = c + dc[d];
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols || out[nr][nc] != 0) d = (d + 1) % 4;
            r += dr[d];
            c += dc[d];
        }
        return out;
    }
}
