// L1 decodeString: stack of (text before '[', repeat count), building with StringBuilders. O(output).
// L2 decodedLength: the same stack over lengths only, never building the string. O(n).
// L3 charAtDecoded: parse into a tree of groups with part lengths, then descend; inside a repeated
//   group only k mod (one copy's length) matters. O(n) parse + O(n) walk.
import java.util.*;

class Solution {
    public String decodeString(String s) {
        ArrayDeque<StringBuilder> before = new ArrayDeque<>();
        ArrayDeque<Integer> times = new ArrayDeque<>();
        StringBuilder current = new StringBuilder();
        int num = 0;
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch >= '0' && ch <= '9') num = num * 10 + (ch - '0');
            else if (ch == '[') {
                before.push(current);
                times.push(num);
                current = new StringBuilder();
                num = 0;
            } else if (ch == ']') {
                StringBuilder outer = before.pop();
                outer.append(current.toString().repeat(times.pop()));
                current = outer;
            } else current.append(ch);
        }
        return current.toString();
    }

    public long decodedLength(String s) {
        ArrayDeque<long[]> stack = new ArrayDeque<>(); // {length before '[', repeat count}
        long len = 0, num = 0;
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch >= '0' && ch <= '9') num = num * 10 + (ch - '0');
            else if (ch == '[') {
                stack.push(new long[] { len, num });
                len = 0;
                num = 0;
            } else if (ch == ']') {
                long[] f = stack.pop();
                len = f[0] + f[1] * len;
            } else len++;
        }
        return len;
    }

    /** A group is a list of parts: literal text (group == null) or a repeated subgroup. */
    private static final class Group {
        final List<String> texts = new ArrayList<>();
        final List<Group> groups = new ArrayList<>();
        final List<Long> partLens = new ArrayList<>();
        long length = 0;
    }

    public String charAtDecoded(String s, long k) {
        Group root = new Group(), group = root;
        ArrayDeque<Group> parents = new ArrayDeque<>();
        ArrayDeque<Long> times = new ArrayDeque<>();
        long num = 0;
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (ch >= '0' && ch <= '9') num = num * 10 + (ch - '0');
            else if (ch == '[') {
                parents.push(group);
                times.push(num);
                group = new Group();
                num = 0;
            } else if (ch == ']') {
                Group parent = parents.pop();
                long len = times.pop() * group.length;
                parent.texts.add(null);
                parent.groups.add(group);
                parent.partLens.add(len);
                parent.length += len;
                group = parent;
            } else {
                int j = i;
                while (j < s.length() && !(s.charAt(j) >= '0' && s.charAt(j) <= '9') && s.charAt(j) != '[' && s.charAt(j) != ']') j++;
                group.texts.add(s.substring(i, j));
                group.groups.add(null);
                group.partLens.add((long) (j - i));
                group.length += j - i;
                i = j - 1;
            }
        }
        if (k < 0 || k >= root.length)
            throw new IllegalArgumentException("index " + k + " out of range for decoded length " + root.length);
        group = root;
        while (true) {
            int i = 0;
            while (k >= group.partLens.get(i)) k -= group.partLens.get(i++);
            if (group.groups.get(i) == null) return String.valueOf(group.texts.get(i).charAt((int) k));
            group = group.groups.get(i); // every copy is identical: only the offset in one copy matters
            k %= group.length;
        }
    }
}
