// L1, L2: build a trie of all words and run one DFS per starting cell guided by it; mark cells
//         visited in place, report each word once, and prune trie leaves once exhausted so later
//         searches skip them. O(cells * 4 * 3^(L-1)) worst case, far less in practice.
// L3: the same search, also recording the path of cells that spelled each word.
import java.util.*;

class Solution {
    private static final int[][] DIRS = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}};

    private static final class Node {
        final Map<String, Node> children = new HashMap<>();
        String word; // set on the node where a word ends
    }

    private static Node buildTrie(String[] words) {
        Node root = new Node();
        for (String w : words) {
            if (w.isEmpty()) continue;
            Node node = root;
            for (int i = 0; i < w.length(); ) {
                int cp = w.codePointAt(i);
                node = node.children.computeIfAbsent(new String(Character.toChars(cp)), k -> new Node());
                i += Character.charCount(cp);
            }
            node.word = w;
        }
        return root;
    }

    /** Calls found.put(word, path) once per word that the board spells. */
    private static void search(String[][] board, String[] words, Map<String, int[][]> found) {
        int rows = board.length, cols = rows == 0 ? 0 : board[0].length;
        Node root = buildTrie(words);
        List<int[]> path = new ArrayList<>();
        for (int r = 0; r < rows; r++) {
            for (int c = 0; c < cols; c++) {
                if (root.children.isEmpty()) return;
                dfs(board, r, c, root, path, found);
            }
        }
    }

    private static void dfs(String[][] board, int r, int c, Node parent, List<int[]> path, Map<String, int[][]> found) {
        String ch = board[r][c];
        Node node = parent.children.get(ch);
        if (node == null) return;
        path.add(new int[] {r, c});
        if (node.word != null) {
            int[][] copy = new int[path.size()][];
            for (int i = 0; i < copy.length; i++) copy[i] = path.get(i).clone();
            found.put(node.word, copy);
            node.word = null; // report each word once
        }
        board[r][c] = "#"; // mark visited in place
        for (int[] d : DIRS) {
            int nr = r + d[0], nc = c + d[1];
            if (nr >= 0 && nr < board.length && nc >= 0 && nc < board[0].length && !board[nr][nc].equals("#")) {
                dfs(board, nr, nc, node, path, found);
            }
        }
        board[r][c] = ch; // restore
        path.remove(path.size() - 1);
        if (node.children.isEmpty() && node.word == null) parent.children.remove(ch); // prune
    }

    public String[] findWords(String[][] board, String[] words) {
        Map<String, int[][]> found = new LinkedHashMap<>();
        search(board, words, found);
        String[] out = found.keySet().toArray(new String[0]);
        Arrays.sort(out);
        return out;
    }

    public Map<String, int[][]> findWordsWithPaths(String[][] board, String[] words) {
        Map<String, int[][]> found = new LinkedHashMap<>();
        search(board, words, found);
        return found;
    }
}
