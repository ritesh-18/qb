// L1, L2: track the range [lo, hi] of possible open-bracket counts ('*' widens it by one each way):
//         O(n) time, O(1) space.
// L3: stacks of unmatched '(' and '*' indices: each ')' matches the latest '(' or else the latest
//     '*' (which becomes '('); leftover '(' need a later '*' (which becomes ')'); other '*' become '_'.
import java.util.*;

class Solution {
    private static void validate(String s) {
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c != '(' && c != ')' && c != '*') {
                throw new IllegalArgumentException("unexpected character \"" + c + "\" at index " + i);
            }
        }
    }

    public boolean checkValidString(String s) {
        validate(s);
        int lo = 0, hi = 0;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '(') {
                lo++;
                hi++;
            } else if (c == ')') {
                lo--;
                hi--;
            } else {
                lo--;
                hi++;
            }
            if (hi < 0) return false; // too many ')' even if every '*' is '('
            if (lo < 0) lo = 0;       // a count below zero is never a real option
        }
        return lo == 0;
    }

    public String resolveStars(String s) {
        validate(s);
        char[] out = s.toCharArray();
        int[] opens = new int[s.length()], stars = new int[s.length()];
        int no = 0, ns = 0;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c == '(') opens[no++] = i;
            else if (c == '*') stars[ns++] = i;
            else if (no > 0) no--;
            else if (ns > 0) out[stars[--ns]] = '(';
            else return null;
        }
        while (no > 0) {
            int open = opens[--no];
            if (ns == 0 || stars[ns - 1] < open) return null;
            out[stars[--ns]] = ')';
        }
        for (int i = 0; i < out.length; i++) if (out[i] == '*') out[i] = '_';
        return new String(out);
    }
}
