// L1, L2: BFS from every border 'O' marks the safe cells; every other 'O' becomes 'X'.
//         O(rows * cols) time and space, iterative.
// L3: flood-fill each 'O' region with an explicit stack and count those never touching the border:
//     O(rows * cols), the board is not modified.
import java.util.*;

class Solution {
    public void solve(String[][] board) {
        int rows = board.length, cols = rows == 0 ? 0 : board[0].length;
        if (rows == 0 || cols == 0) return;
        boolean[] safe = new boolean[rows * cols];
        int[] queue = new int[rows * cols];
        int tail = 0;
        for (int c = 0; c < cols; c++) {
            tail = seed(board, safe, queue, tail, 0, c);
            tail = seed(board, safe, queue, tail, rows - 1, c);
        }
        for (int r = 0; r < rows; r++) {
            tail = seed(board, safe, queue, tail, r, 0);
            tail = seed(board, safe, queue, tail, r, cols - 1);
        }
        for (int head = 0; head < tail; head++) {
            int r = queue[head] / cols, c = queue[head] % cols;
            if (r > 0) tail = seed(board, safe, queue, tail, r - 1, c);
            if (r + 1 < rows) tail = seed(board, safe, queue, tail, r + 1, c);
            if (c > 0) tail = seed(board, safe, queue, tail, r, c - 1);
            if (c + 1 < cols) tail = seed(board, safe, queue, tail, r, c + 1);
        }
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                if (board[r][c].equals("O") && !safe[r * cols + c]) board[r][c] = "X";
            }
        }
    }

    private static int seed(String[][] board, boolean[] safe, int[] queue, int tail, int r, int c) {
        int idx = r * board[0].length + c;
        if (board[r][c].equals("O") && !safe[idx]) {
            safe[idx] = true;
            queue[tail++] = idx;
        }
        return tail;
    }

    public int countClosedRegions(String[][] board) {
        int rows = board.length, cols = rows == 0 ? 0 : board[0].length;
        boolean[] seen = new boolean[rows * cols];
        int[] stack = new int[rows * cols];
        int closed = 0;
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                int start = r * cols + c;
                if (!board[r][c].equals("O") || seen[start]) continue;
                boolean touchesBorder = false;
                int top = 0;
                stack[top++] = start;
                seen[start] = true;
                while (top > 0) {
                    int cell = stack[--top];
                    int cr = cell / cols, cc = cell % cols;
                    if (cr == 0 || cc == 0 || cr == rows - 1 || cc == cols - 1) touchesBorder = true;
                    int[][] next = {{cr - 1, cc}, {cr + 1, cc}, {cr, cc - 1}, {cr, cc + 1}};
                    for (int[] p : next) {
                        if (p[0] < 0 || p[0] >= rows || p[1] < 0 || p[1] >= cols) continue;
                        int n = p[0] * cols + p[1];
                        if (board[p[0]][p[1]].equals("O") && !seen[n]) {
                            seen[n] = true;
                            stack[top++] = n;
                        }
                    }
                }
                if (!touchesBorder) closed++;
            }
        }
        return closed;
    }
}
