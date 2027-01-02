// L1: backtracking over the keypad letters: O(4^n * n) time and output.
// L2: the count is the product of group sizes (O(n)); the k-th combination is k written in the
//     mixed radix of the group sizes, least significant digit last: O(n).
// L3: build a trie of dictionary words of the right length, then walk it only along keypad letters,
//     in order, so the results come out sorted and unique: O(total dictionary length + visited nodes).
import java.util.*;

class Solution {
    private static final String[] KEYPAD = {"", "", "abc", "def", "ghi", "jkl", "mno", "pqrs", "tuv", "wxyz"};

    private static String[] lettersFor(String digits) {
        String[] out = new String[digits.length()];
        for (int i = 0; i < digits.length(); i++) {
            char d = digits.charAt(i);
            if (d < '2' || d > '9') throw new IllegalArgumentException("invalid digit: \"" + d + "\"");
            out[i] = KEYPAD[d - '0'];
        }
        return out;
    }

    public String[] letterCombinations(String digits) {
        String[] groups = lettersFor(digits);
        if (groups.length == 0) return new String[0];
        List<String> out = new ArrayList<>();
        combine(groups, 0, new char[groups.length], out);
        return out.toArray(new String[0]);
    }

    private static void combine(String[] groups, int i, char[] buf, List<String> out) {
        if (i == groups.length) {
            out.add(new String(buf));
            return;
        }
        for (char ch : groups[i].toCharArray()) {
            buf[i] = ch;
            combine(groups, i + 1, buf, out);
        }
    }

    public long countLetterCombinations(String digits) {
        String[] groups = lettersFor(digits);
        if (groups.length == 0) return 0;
        long prod = 1;
        for (String g : groups) prod *= g.length();
        return prod;
    }

    public String letterCombinationAt(String digits, long k) {
        String[] groups = lettersFor(digits);
        long total = countLetterCombinations(digits);
        if (k < 0 || k >= total) throw new IllegalArgumentException("k must be an integer in [0, " + total + ")");
        char[] out = new char[groups.length];
        for (int i = groups.length - 1; i >= 0; i--) {
            String g = groups[i];
            out[i] = g.charAt((int) (k % g.length()));
            k /= g.length();
        }
        return new String(out);
    }

    private static final class TrieNode {
        final Map<Character, TrieNode> children = new HashMap<>();
        String word;
    }

    public String[] validWords(String digits, String[] dictionary) {
        String[] groups = lettersFor(digits);
        if (groups.length == 0) return new String[0];
        TrieNode root = new TrieNode();
        for (String w : dictionary) {
            if (w.length() != groups.length) continue;
            TrieNode node = root;
            for (char ch : w.toCharArray()) node = node.children.computeIfAbsent(ch, x -> new TrieNode());
            node.word = w;
        }
        List<String> found = new ArrayList<>();
        walk(root, groups, 0, found);
        return found.toArray(new String[0]); // sorted and unique: letters tried in order, one word per leaf
    }

    private static void walk(TrieNode node, String[] groups, int i, List<String> found) {
        if (i == groups.length) {
            if (node.word != null) found.add(node.word);
            return;
        }
        for (char ch : groups[i].toCharArray()) {
            TrieNode next = node.children.get(ch);
            if (next != null) walk(next, groups, i + 1, found);
        }
    }
}
