// L1, L2: DFS backtracking from every cell with a visited grid: O(rows * cols * 3^len) worst case.
//         Pruning: reject when the board lacks enough of some letter, and search from whichever end
//         of the word is rarer on the board.
// L3: the same search, recording the path of cells; null when the word is absent.
import java.util.*;

class Solution {
    private static final int[][] DIRS = {{-1, 0}, {0, -1}, {0, 1}, {1, 0}};

    private static Map<String, Integer> boardCounts(String[][] board) {
        Map<String, Integer> m = new HashMap<>();
        for (String[] row : board) for (String ch : row) m.merge(ch, 1, Integer::sum);
        return m;
    }

    /** Cheap rejection: the board must hold at least as many of each letter as the word needs. */
    private static boolean boardCanSpell(String[][] board, String word, Map<String, Integer> counts) {
        int cells = board.length * (board.length == 0 ? 0 : board[0].length);
        if (word.length() > cells) return false;
        Map<String, Integer> need = new HashMap<>();
        for (int i = 0; i < word.length(); i++) need.merge(String.valueOf(word.charAt(i)), 1, Integer::sum);
        for (Map.Entry<String, Integer> e : need.entrySet()) {
            if (counts.getOrDefault(e.getKey(), 0) < e.getValue()) return false;
        }
        return true;
    }

    public boolean exist(String[][] board, String word) {
        if (word.isEmpty()) return true;
        Map<String, Integer> counts = boardCounts(board);
        if (!boardCanSpell(board, word, counts)) return false;
        int first = counts.getOrDefault(String.valueOf(word.charAt(0)), 0);
        int last = counts.getOrDefault(String.valueOf(word.charAt(word.length() - 1)), 0);
        String w = last < first ? new StringBuilder(word).reverse().toString() : word;
        return search(board, w, null);
    }

    public int[][] findPath(String[][] board, String word) {
        if (word.isEmpty()) return new int[0][];
        if (!boardCanSpell(board, word, boardCounts(board))) return null;
        List<int[]> path = new ArrayList<>();
        return search(board, word, path) ? path.toArray(new int[0][]) : null;
    }

    private static boolean search(String[][] board, String word, List<int[]> path) {
        int rows = board.length, cols = rows == 0 ? 0 : board[0].length;
        boolean[][] visited = new boolean[rows][cols];
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                if (dfs(board, word, r, c, 0, visited, path)) return true;
            }
        }
        return false;
    }

    private static boolean dfs(String[][] board, String word, int r, int c, int i, boolean[][] visited, List<int[]> path) {
        String cell = board[r][c];
        if (cell.length() != 1 || cell.charAt(0) != word.charAt(i)) return false;
        if (path != null) path.add(new int[] {r, c});
        if (i == word.length() - 1) return true;
        visited[r][c] = true;
        for (int[] d : DIRS) {
            int nr = r + d[0], nc = c + d[1];
            if (nr < 0 || nc < 0 || nr >= board.length || nc >= board[0].length || visited[nr][nc]) continue;
            if (dfs(board, word, nr, nc, i + 1, visited, path)) return true;
        }
        visited[r][c] = false; // backtrack
        if (path != null) path.remove(path.size() - 1);
        return false;
    }
}
