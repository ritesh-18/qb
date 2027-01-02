// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
import java.util.*;

class Solution {
    /**
     * L1, L2. L1: groups in order of first appearance; words keep input order.
     */
    public String[][] groupAnagrams(String[] words) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L2. L2: 26 letter counts joined by ','.
     */
    public String anagramKey(String word) {
        throw new UnsupportedOperationException("TODO");
    }
}

/**
 * L3. L3: a live index of words grouped by anagram class.
 */
class AnagramIndex {
    public AnagramIndex() {
    }

    public void add(String word) {
        throw new UnsupportedOperationException("TODO");
    }

    public boolean remove(String word) {
        throw new UnsupportedOperationException("TODO");
    }

    public String[] anagramsOf(String word) {
        throw new UnsupportedOperationException("TODO");
    }

    public int groupCount() { // a getter in TypeScript
        throw new UnsupportedOperationException("TODO");
    }
}
