// L1, L2: bitmask backtracking (used digits per row, column and box) that always branches on the
//         empty cell with the fewest candidates (MRV). The board is written only once solved.
// L3: the same search, counting solutions and stopping as soon as `limit` are found.
import java.util.*;

class Solution {
    private static final int ALL = 0x1ff; // nine bits: bit d-1 means digit d

    private static final class State {
        final int[] grid = new int[81]; // 0 = empty, otherwise 1..9
        final int[] rows = new int[9], cols = new int[9], boxes = new int[9];
        int found;
        int limit;
    }

    private static int boxOf(int r, int c) {
        return (r / 3) * 3 + c / 3;
    }

    private static void checkShape(String[][] board) {
        if (board.length != 9) throw new IllegalArgumentException("board must be 9 x 9");
        for (String[] row : board) {
            if (row.length != 9) throw new IllegalArgumentException("board must be 9 x 9");
            for (String ch : row) {
                if (!ch.equals(".") && !(ch.length() == 1 && ch.charAt(0) >= '1' && ch.charAt(0) <= '9')) {
                    throw new IllegalArgumentException("invalid cell \"" + ch + "\"");
                }
            }
        }
    }

    /** Parses the board. Returns null if two givens clash in a row, column or box. */
    private static State parse(String[][] board) {
        checkShape(board);
        State s = new State();
        for (int r = 0; r < 9; r++) {
            for (int c = 0; c < 9; c++) {
                String ch = board[r][c];
                if (ch.equals(".")) continue;
                int d = ch.charAt(0) - '0';
                int bit = 1 << (d - 1);
                int b = boxOf(r, c);
                if (((s.rows[r] | s.cols[c] | s.boxes[b]) & bit) != 0) return null;
                s.rows[r] |= bit;
                s.cols[c] |= bit;
                s.boxes[b] |= bit;
                s.grid[r * 9 + c] = d;
            }
        }
        return s;
    }

    /** DFS on the most constrained cell; returns true once s.found reaches s.limit. */
    private static boolean search(State s) {
        int best = -1, bestMask = 0, bestCount = 10;
        for (int i = 0; i < 81; i++) {
            if (s.grid[i] != 0) continue;
            int r = i / 9, c = i % 9;
            int mask = ALL & ~(s.rows[r] | s.cols[c] | s.boxes[boxOf(r, c)]);
            int count = Integer.bitCount(mask);
            if (count < bestCount) {
                best = i;
                bestMask = mask;
                bestCount = count;
                if (count <= 1) break; // can't do better than a forced (or dead) cell
            }
        }
        if (best == -1) return ++s.found >= s.limit; // no empty cells left: a solution
        if (bestCount == 0) return false;            // dead end
        int r = best / 9, c = best % 9, b = boxOf(r, c);
        int mask = bestMask;
        while (mask != 0) {
            int bit = mask & -mask;
            mask ^= bit;
            s.rows[r] |= bit;
            s.cols[c] |= bit;
            s.boxes[b] |= bit;
            s.grid[best] = Integer.numberOfTrailingZeros(bit) + 1;
            if (search(s)) return true;
            s.rows[r] &= ~bit;
            s.cols[c] &= ~bit;
            s.boxes[b] &= ~bit;
            s.grid[best] = 0;
        }
        return false;
    }

    public boolean solveSudoku(String[][] board) {
        State s = parse(board);
        if (s == null) return false;
        s.limit = 1;
        if (!search(s)) return false; // every guess was undone; the caller's board is untouched
        for (int i = 0; i < 81; i++) board[i / 9][i % 9] = String.valueOf(s.grid[i]);
        return true;
    }

    public int countSolutions(String[][] board, int limit) {
        if (limit < 1) throw new IllegalArgumentException("limit must be an integer >= 1");
        State s = parse(board);
        if (s == null) return 0;
        s.limit = limit;
        search(s);
        return s.found;
    }
}
