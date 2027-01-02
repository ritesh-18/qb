// Write your solution here. The tests call these methods; keep the class names and method signatures.
// Throw IllegalArgumentException (or RangeError) for invalid input: the tests expect a RangeError.
// TypeError and SyntaxError classes are provided too, for tests that expect those.
import java.util.*;

class Solution {
    /**
     * L1, L2. L1 (and L2: must be O(n)). Indices [i, j] with i < j, or null.
     */
    public int[] twoSum(int[] nums, int target) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L2. L2: input is sorted ascending. O(1) extra space.
     */
    public int[] twoSumSorted(int[] sorted, int target) {
        throw new UnsupportedOperationException("TODO");
    }

    /**
     * L3. L3: every distinct value pair [a, b] with a <= b, sorted by a.
     */
    public int[][] twoSumAllPairs(int[] nums, int target) {
        throw new UnsupportedOperationException("TODO");
    }
}

/**
 * L3. L3: numbers arrive one at a time.
 */
class TwoSumStream {
    public TwoSumStream() {
    }

    public void add(int n) {
        throw new UnsupportedOperationException("TODO");
    }

    public boolean find(int target) {
        throw new UnsupportedOperationException("TODO");
    }
}
