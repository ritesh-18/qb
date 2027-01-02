// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   class Version { int timestamp; String value; Version(timestamp, value) ... }
import java.util.*;


/**
 * L1, L2, L3.
 */
class TimeMap {
    public TimeMap() {
    }

    /**
     * L1. L3: timestamps may arrive out of order; the same key and timestamp overwrites.
     */
    public void set(String key, String value, int timestamp) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L1 (L2: O(log n)). Value with the largest timestamp <= t, or ''.
     */
    public String get(String key, int timestamp) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. Versions with from <= timestamp <= to, ascending. RangeError if from > to.
     */
    public Version[] history(String key, int from, int to) {
        throw new UnsupportedOperationException("TODO");
    }
}
