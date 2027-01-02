// L1 isValid: stack of openers; each closer must match the top. O(n) time, O(n) space.
// L2 firstError: stack of opener indices; report the first bad closer or the oldest unclosed opener. O(n).
// L3 minRemoveToMakeValid: mark unmatched ')' while scanning and leftover '(' at the end, then
//   rebuild without them. O(n).
import java.util.*;

class Solution {
    private static char opener(char closer) {
        switch (closer) {
            case ')': return '(';
            case ']': return '[';
            case '}': return '{';
            default: return 0;
        }
    }

    private static boolean isOpener(char c) {
        return c == '(' || c == '[' || c == '{';
    }

    public boolean isValid(String s) {
        if (s.length() % 2 == 1) return false; // odd length can never balance
        ArrayDeque<Character> stack = new ArrayDeque<>();
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (isOpener(ch)) stack.push(ch);
            else if (stack.isEmpty() || stack.pop() != opener(ch)) return false;
        }
        return stack.isEmpty();
    }

    public int firstError(String s) {
        // Indices, not characters, so we can report where an unclosed opener is.
        ArrayDeque<Integer> stack = new ArrayDeque<>();
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (isOpener(ch)) stack.push(i);
            else if (opener(ch) != 0) {
                if (stack.isEmpty() || s.charAt(stack.pop()) != opener(ch)) return i;
            }
        }
        return stack.isEmpty() ? -1 : stack.peekLast(); // the oldest unclosed opener
    }

    public String minRemoveToMakeValid(String s) {
        boolean[] remove = new boolean[s.length()];
        ArrayDeque<Integer> open = new ArrayDeque<>();
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch == '(') open.push(i);
            else if (ch == ')') {
                if (!open.isEmpty()) open.pop();
                else remove[i] = true; // a ')' with nothing to match
            }
        }
        for (int i : open) remove[i] = true; // '(' never closed
        StringBuilder out = new StringBuilder();
        for (int i = 0; i < s.length(); i++) if (!remove[i]) out.append(s.charAt(i));
        return out.toString();
    }
}
