// L1: row-by-row backtracking with column and both-diagonal occupancy arrays: O(n!) time.
// L2: the same search on bitmasks (columns, left and right diagonals), counting only: O(n!), fast.
// L3: validate and mark the given queens, then backtrack over the empty rows; null if impossible.
import java.util.*;

class Solution {
    private static void assertSize(int n) {
        if (n < 1) throw new IllegalArgumentException("n must be an integer >= 1");
    }

    public String[][] solveNQueens(int n) {
        assertSize(n);
        List<String[]> out = new ArrayList<>();
        place(n, 0, new int[n], new boolean[n], new boolean[2 * n], new boolean[2 * n], out);
        return out.toArray(new String[0][]);
    }

    private static void place(int n, int r, int[] cols, boolean[] usedCol, boolean[] usedDiag, boolean[] usedAnti,
                              List<String[]> out) {
        if (r == n) {
            String[] board = new String[n];
            for (int i = 0; i < n; i++) {
                char[] row = new char[n];
                Arrays.fill(row, '.');
                row[cols[i]] = 'Q';
                board[i] = new String(row);
            }
            out.add(board);
            return;
        }
        for (int c = 0; c < n; c++) {
            if (usedCol[c] || usedDiag[r + c] || usedAnti[r - c + n]) continue;
            usedCol[c] = usedDiag[r + c] = usedAnti[r - c + n] = true;
            cols[r] = c;
            place(n, r + 1, cols, usedCol, usedDiag, usedAnti, out);
            usedCol[c] = usedDiag[r + c] = usedAnti[r - c + n] = false;
        }
    }

    public int totalNQueens(int n) {
        assertSize(n);
        if (n > 30) throw new IllegalArgumentException("n must be at most 30 for the bitmask version");
        return count((1 << n) - 1, 0, 0, 0);
    }

    private static int count(int full, int cols, int left, int right) {
        if (cols == full) return 1;
        int total = 0;
        int free = full & ~(cols | left | right);
        while (free != 0) {
            int bit = free & -free; // lowest free column
            free ^= bit;
            total += count(full, cols | bit, ((left | bit) << 1) & full, (right | bit) >>> 1);
        }
        return total;
    }

    public int[] completeQueens(int n, int[] placed) {
        assertSize(n);
        if (placed.length != n) throw new IllegalArgumentException("placed must have length " + n);
        for (int c : placed) {
            if (c < -1 || c >= n) throw new IllegalArgumentException("invalid column " + c);
        }
        boolean[] usedCol = new boolean[n], usedDiag = new boolean[2 * n], usedAnti = new boolean[2 * n];
        for (int r = 0; r < n; r++) {
            int c = placed[r];
            if (c == -1) continue;
            if (usedCol[c] || usedDiag[r + c] || usedAnti[r - c + n]) return null;
            usedCol[c] = usedDiag[r + c] = usedAnti[r - c + n] = true;
        }
        int[] cols = placed.clone();
        return fill(n, 0, placed, cols, usedCol, usedDiag, usedAnti) ? cols : null;
    }

    private static boolean fill(int n, int r, int[] placed, int[] cols, boolean[] usedCol, boolean[] usedDiag,
                                boolean[] usedAnti) {
        while (r < n && placed[r] != -1) r++; // skip rows with a given queen
        if (r == n) return true;
        for (int c = 0; c < n; c++) {
            if (usedCol[c] || usedDiag[r + c] || usedAnti[r - c + n]) continue;
            usedCol[c] = usedDiag[r + c] = usedAnti[r - c + n] = true;
            cols[r] = c;
            if (fill(n, r + 1, placed, cols, usedCol, usedDiag, usedAnti)) return true;
            usedCol[c] = usedDiag[r + c] = usedAnti[r - c + n] = false;
        }
        cols[r] = -1;
        return false;
    }
}
