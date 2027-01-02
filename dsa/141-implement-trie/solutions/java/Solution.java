// L1: a trie of code points; each node counts the words passing through it (pass) and ending at it
//     (end). insert/search/startsWith are O(word length).
// L2: the same counters answer countWordsEqualTo / countWordsStartingWith in O(length); erase
//     decrements along the path and prunes the branch once its pass count reaches zero.
// L3: suggest is a DFS over children in sorted order stopping after k words; matchPattern is a DFS
//     where '.' tries every child.
import java.util.*;

class Trie {
    private static final class Node {
        final TreeMap<Integer, Node> children = new TreeMap<>(); // code point -> child, sorted
        int pass; // stored words going through this node (including those ending here)
        int end;  // stored words ending exactly here
    }

    private final Node root = new Node();

    public Trie() {
    }

    public void insert(String word) {
        Node node = root;
        node.pass++;
        for (int ch : word.codePoints().toArray()) {
            node = node.children.computeIfAbsent(ch, k -> new Node());
            node.pass++;
        }
        node.end++;
    }

    public boolean search(String word) {
        return countWordsEqualTo(word) > 0;
    }

    public boolean startsWith(String prefix) {
        return countWordsStartingWith(prefix) > 0;
    }

    public int size() {
        return root.pass;
    }

    public int countWordsEqualTo(String word) {
        Node node = walk(word);
        return node == null ? 0 : node.end;
    }

    public int countWordsStartingWith(String prefix) {
        Node node = walk(prefix);
        return node == null ? 0 : node.pass;
    }

    public boolean erase(String word) {
        if (countWordsEqualTo(word) == 0) return false;
        Node node = root;
        node.pass--;
        for (int ch : word.codePoints().toArray()) {
            Node next = node.children.get(ch);
            if (--next.pass == 0) {
                node.children.remove(ch); // nothing else uses this branch
                return true;
            }
            node = next;
        }
        node.end--;
        return true;
    }

    public String[] suggest(String prefix, int k) {
        List<String> out = new ArrayList<>();
        Node start = walk(prefix);
        if (start != null && k > 0) collect(start, new StringBuilder(prefix), k, out);
        return out.toArray(new String[0]);
    }

    private static void collect(Node node, StringBuilder path, int k, List<String> out) {
        if (node.end > 0) out.add(path.toString());
        for (Map.Entry<Integer, Node> e : node.children.entrySet()) {
            if (out.size() >= k) return;
            int mark = path.length();
            path.appendCodePoint(e.getKey());
            collect(e.getValue(), path, k, out);
            path.setLength(mark);
        }
    }

    public boolean matchPattern(String pattern) {
        return match(root, pattern.codePoints().toArray(), 0);
    }

    private static boolean match(Node node, int[] chars, int i) {
        if (i == chars.length) return node.end > 0;
        if (chars[i] == '.') {
            for (Node child : node.children.values()) if (match(child, chars, i + 1)) return true;
            return false;
        }
        Node next = node.children.get(chars[i]);
        return next != null && match(next, chars, i + 1);
    }

    private Node walk(String s) {
        Node node = root;
        for (int i = 0; i < s.length() && node != null; ) {
            int ch = s.codePointAt(i);
            node = node.children.get(ch);
            i += Character.charCount(ch);
        }
        return node;
    }
}
