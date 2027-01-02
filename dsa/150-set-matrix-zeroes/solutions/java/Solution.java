// L1, L2: O(1) extra space: row 0 and column 0 mark which rows and columns to clear; two booleans
//         remember whether row 0 / column 0 held a zero themselves. O(rows * cols).
// L3: Game of Life in place: bit 0 is the current state, bit 1 the next, so neighbours still read
//     the old value; shift right at the end. O(rows * cols), O(1) extra space.
import java.util.*;

class Solution {
    private static int assertRectangular(int[][] matrix) {
        int cols = matrix.length == 0 ? 0 : matrix[0].length;
        for (int[] row : matrix) {
            if (row.length != cols) throw new IllegalArgumentException("rows must all have the same length");
        }
        return cols;
    }

    public void setZeroes(int[][] matrix) {
        int rows = matrix.length, cols = assertRectangular(matrix);
        if (rows == 0 || cols == 0) return;
        boolean firstRowZero = false, firstColZero = false;
        for (int c = 0; c < cols; c++) if (matrix[0][c] == 0) firstRowZero = true;
        for (int r = 0; r < rows; r++) if (matrix[r][0] == 0) firstColZero = true;
        for (int r = 1; r < rows; r++) {
            for (int c = 1; c < cols; c++) {
                if (matrix[r][c] == 0) {
                    matrix[0][c] = 0;
                    matrix[r][0] = 0;
                }
            }
        }
        for (int r = 1; r < rows; r++) {
            boolean rowMarked = matrix[r][0] == 0;
            for (int c = 1; c < cols; c++) if (rowMarked || matrix[0][c] == 0) matrix[r][c] = 0;
        }
        if (firstRowZero) Arrays.fill(matrix[0], 0);
        if (firstColZero) for (int r = 0; r < rows; r++) matrix[r][0] = 0;
    }

    public void gameOfLife(int[][] board) {
        int rows = board.length, cols = assertRectangular(board);
        for (int[] row : board) {
            for (int v : row) if (v != 0 && v != 1) throw new IllegalArgumentException("cells must be 0 or 1");
        }
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                int live = 0;
                for (int dr = -1; dr <= 1; dr++) {
                    for (int dc = -1; dc <= 1; dc++) {
                        if (dr == 0 && dc == 0) continue;
                        int nr = r + dr, nc = c + dc;
                        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) live += board[nr][nc] & 1;
                    }
                }
                int alive = board[r][c] & 1;
                if ((alive == 1 && (live == 2 || live == 3)) || (alive == 0 && live == 3)) board[r][c] |= 2;
            }
        }
        for (int[] row : board) for (int c = 0; c < cols; c++) row[c] >>= 1;
    }
}
