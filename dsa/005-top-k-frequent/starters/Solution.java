// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
import java.util.*;

class Solution {
    /**
     * L1, L2. L1 (L2: must scale to 200k). Highest count first; ties -> smaller value first.
     */
    public int[] topKFrequent(int[] nums, int k) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. L3: highest count first; ties -> alphabetical (plain `<`).
     */
    public String[] topKFrequentWords(String[] words, int k) {
        throw new UnsupportedOperationException("TODO");
    }
}

/**
 * L3. L3: live counts with top-k queries.
 */
class FrequencyTracker {
    public FrequencyTracker() {
    }

    public void add(String item) {
        throw new UnsupportedOperationException("TODO");
    }

    public boolean remove(String item) {
        throw new UnsupportedOperationException("TODO");
    }

    public int count(String item) {
        throw new UnsupportedOperationException("TODO");
    }

    public String[] top(int k) {
        throw new UnsupportedOperationException("TODO");
    }
}
