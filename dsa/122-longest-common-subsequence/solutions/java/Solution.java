// L1, L2: classic LCS DP with two rolling rows over the shorter string: O(m * n) time, O(min(m, n)) space.
// L3: a full suffix table t[i][j] = LCS of a[i..] and b[j..], then walk it greedily from the start
//     to rebuild one LCS, or a line diff (keep / delete / insert). O(m * n).
import java.util.*;

class Solution {
    public int lcsLength(String a, String b) {
        if (b.length() > a.length()) { String t = a; a = b; b = t; }
        int n = b.length();
        if (n == 0) return 0;
        int[] prev = new int[n + 1], cur = new int[n + 1];
        for (int i = 1; i <= a.length(); i++) {
            char ca = a.charAt(i - 1);
            for (int j = 1; j <= n; j++) {
                cur[j] = ca == b.charAt(j - 1) ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
            }
            int[] t = prev; prev = cur; cur = t;
        }
        return prev[n];
    }

    /** t[i][j] = LCS length of a[i..] and b[j..], for any element type compared with equals. */
    private static <T> int[][] suffixTable(List<T> a, List<T> b) {
        int m = a.size(), n = b.size();
        int[][] t = new int[m + 1][n + 1];
        for (int i = m - 1; i >= 0; i--) {
            for (int j = n - 1; j >= 0; j--) {
                t[i][j] = a.get(i).equals(b.get(j)) ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
            }
        }
        return t;
    }

    private static List<Character> chars(String s) {
        List<Character> out = new ArrayList<>(s.length());
        for (char ch : s.toCharArray()) out.add(ch);
        return out;
    }

    public String lcsString(String a, String b) {
        int[][] t = suffixTable(chars(a), chars(b));
        StringBuilder out = new StringBuilder();
        int i = 0, j = 0;
        while (i < a.length() && j < b.length()) {
            if (a.charAt(i) == b.charAt(j)) {
                out.append(a.charAt(i));
                i++;
                j++;
            } else if (t[i + 1][j] >= t[i][j + 1]) {
                i++;
            } else {
                j++;
            }
        }
        return out.toString();
    }

    public DiffLinesResult[] diffLines(String[] a, String[] b) {
        int[][] t = suffixTable(Arrays.asList(a), Arrays.asList(b));
        List<DiffLinesResult> ops = new ArrayList<>();
        int i = 0, j = 0;
        while (i < a.length && j < b.length) {
            if (a[i].equals(b[j])) {
                ops.add(new DiffLinesResult("keep", a[i]));
                i++;
                j++;
            } else if (t[i + 1][j] >= t[i][j + 1]) {
                ops.add(new DiffLinesResult("delete", a[i++]));
            } else {
                ops.add(new DiffLinesResult("insert", b[j++]));
            }
        }
        while (i < a.length) ops.add(new DiffLinesResult("delete", a[i++]));
        while (j < b.length) ops.add(new DiffLinesResult("insert", b[j++]));
        return ops.toArray(new DiffLinesResult[0]);
    }
}
