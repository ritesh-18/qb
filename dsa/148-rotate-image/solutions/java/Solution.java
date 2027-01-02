// L2: k quarter turns in place with O(1) extra space: 1 = transpose then mirror rows,
//     3 = mirror rows then transpose, 2 = reverse every row and the row order. O(n^2).
// L3: rotating an m x n matrix clockwise into a new n x m one: out[c][r] = matrix[m - 1 - r][c]. O(mn).
// (L1, generic rotate, is TypeScript-only for now.)
import java.util.*;

class Solution {
    private static void assertSquare(int[][] matrix) {
        for (int[] row : matrix) {
            if (row.length != matrix.length) throw new IllegalArgumentException("matrix must be n x n");
        }
    }

    private static void transpose(int[][] m) {
        for (int i = 0; i < m.length; i++) {
            for (int j = i + 1; j < m.length; j++) {
                int t = m[i][j];
                m[i][j] = m[j][i];
                m[j][i] = t;
            }
        }
    }

    private static void reverseRows(int[][] m) {
        for (int[] row : m) {
            for (int a = 0, b = row.length - 1; a < b; a++, b--) {
                int t = row[a];
                row[a] = row[b];
                row[b] = t;
            }
        }
    }

    public void rotateTimes(int[][] matrix, int k) {
        assertSquare(matrix);
        int turns = ((k % 4) + 4) % 4;
        if (turns == 1) {
            transpose(matrix);
            reverseRows(matrix);
        } else if (turns == 2) {
            reverseRows(matrix);
            for (int top = 0, bottom = matrix.length - 1; top < bottom; top++, bottom--) {
                for (int j = 0; j < matrix.length; j++) { // swap contents, keeping the row arrays in place
                    int t = matrix[top][j];
                    matrix[top][j] = matrix[bottom][j];
                    matrix[bottom][j] = t;
                }
            }
        } else if (turns == 3) {
            reverseRows(matrix);
            transpose(matrix);
        }
    }

    public int[][] rotateRect(int[][] matrix) {
        int m = matrix.length;
        if (m == 0) return new int[0][];
        int n = matrix[0].length;
        for (int[] row : matrix) {
            if (row.length != n) throw new IllegalArgumentException("rows must all have the same length");
        }
        int[][] out = new int[n][m];
        for (int c = 0; c < n; c++) {
            for (int r = 0; r < m; r++) out[c][r] = matrix[m - 1 - r][c];
        }
        return out;
    }
}
