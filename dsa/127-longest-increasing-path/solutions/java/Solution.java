// L1, L2: topological peeling instead of recursion: start from cells with no larger neighbour
//         (len 1) and push length down to smaller neighbours in Kahn order. O(m * n), no recursion.
// L3: from the cell with the longest path, repeatedly step to a larger neighbour whose length is
//     exactly one less, reconstructing one longest path.
import java.util.*;

class Solution {
    private static final int[] DR = {1, -1, 0, 0};
    private static final int[] DC = {0, 0, 1, -1};

    /** len[i] = length of the longest increasing path starting at cell i (row-major). */
    private static int[] longestFrom(long[] val, int m, int n) {
        int size = m * n;
        int[] len = new int[size];
        int[] out = new int[size]; // larger neighbours not yet finished
        int[] queue = new int[size];
        int tail = 0;
        for (int i = 0; i < size; i++) {
            int r = i / n, c = i % n, k = 0;
            for (int d = 0; d < 4; d++) {
                int nr = r + DR[d], nc = c + DC[d];
                if (nr >= 0 && nr < m && nc >= 0 && nc < n && val[nr * n + nc] > val[i]) k++;
            }
            out[i] = k;
            if (k == 0) {
                len[i] = 1;
                queue[tail++] = i;
            }
        }
        for (int head = 0; head < tail; head++) {
            int i = queue[head], r = i / n, c = i % n;
            for (int d = 0; d < 4; d++) {
                int nr = r + DR[d], nc = c + DC[d];
                if (nr < 0 || nr >= m || nc < 0 || nc >= n) continue;
                int j = nr * n + nc;
                if (val[j] >= val[i]) continue; // only smaller neighbours can step up into i
                len[j] = Math.max(len[j], len[i] + 1);
                if (--out[j] == 0) queue[tail++] = j;
            }
        }
        return len;
    }

    public int longestIncreasingPath(long[][] matrix) {
        int m = matrix.length, n = m == 0 ? 0 : matrix[0].length;
        long[] val = new long[m * n];
        for (int r = 0; r < m; r++) for (int c = 0; c < n; c++) val[r * n + c] = matrix[r][c];
        int best = 0;
        for (int l : longestFrom(val, m, n)) best = Math.max(best, l);
        return best;
    }

    public int[][] longestIncreasingPathCells(int[][] matrix) {
        int m = matrix.length, n = m == 0 ? 0 : matrix[0].length;
        if (m * n == 0) return new int[0][];
        long[] val = new long[m * n];
        for (int r = 0; r < m; r++) for (int c = 0; c < n; c++) val[r * n + c] = matrix[r][c];
        int[] len = longestFrom(val, m, n);
        int start = 0;
        for (int i = 1; i < len.length; i++) if (len[i] > len[start]) start = i;
        int[][] path = new int[len[start]][];
        int i = start;
        for (int step = 0; ; step++) {
            int r = i / n, c = i % n;
            path[step] = new int[] {r, c};
            if (len[i] == 1) break;
            for (int d = 0; d < 4; d++) {
                int nr = r + DR[d], nc = c + DC[d];
                if (nr < 0 || nr >= m || nc < 0 || nc >= n) continue;
                int j = nr * n + nc;
                if (val[j] > val[i] && len[j] == len[i] - 1) {
                    i = j;
                    break;
                }
            }
        }
        return path;
    }
}
