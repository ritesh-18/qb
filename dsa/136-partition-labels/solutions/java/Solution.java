// L1, L2: record each character's last index, then sweep: a piece ends where the sweep index meets
//         the furthest last-occurrence seen so far. O(n) time, O(alphabet) space.
// (L3, the streaming version, is TypeScript-only for now.)
import java.util.*;

class Solution {
    public int[] partitionLabels(String s) {
        Map<Character, Integer> last = new HashMap<>();
        for (int i = 0; i < s.length(); i++) last.put(s.charAt(i), i);
        List<Integer> sizes = new ArrayList<>();
        int start = 0, end = 0;
        for (int i = 0; i < s.length(); i++) {
            end = Math.max(end, last.get(s.charAt(i)));
            if (i == end) {
                sizes.add(end - start + 1);
                start = i + 1;
            }
        }
        return sizes.stream().mapToInt(Integer::intValue).toArray();
    }
}
