// L1: XOR everything: pairs cancel. O(n) time, O(1) space.
// L2: bitwise state machine (ones, twos) counting each bit mod 3: O(n), O(1).
// L3: XOR gives a ^ b; any set bit of it (the lowest) splits the numbers into two groups, each
//     containing one of the singles. O(n), O(1). Returned in ascending order.
import java.util.*;

class Solution {
    public long singleNumber(long[] nums) {
        if (nums.length == 0) throw new IllegalArgumentException("nums must not be empty");
        long acc = 0;
        for (long x : nums) acc ^= x;
        return acc;
    }

    public long singleNumberII(long[] nums) {
        if (nums.length == 0) throw new IllegalArgumentException("nums must not be empty");
        long ones = 0, twos = 0;
        for (long x : nums) {
            ones = (ones ^ x) & ~twos;
            twos = (twos ^ x) & ~ones;
        }
        return ones;
    }

    public long[] singleNumberIII(long[] nums) {
        if (nums.length < 2) throw new IllegalArgumentException("nums must contain at least two numbers");
        long both = 0;
        for (long x : nums) both ^= x;
        long lowBit = both & -both; // lowest set bit
        long a = 0, b = 0;
        for (long x : nums) {
            if ((x & lowBit) != 0) a ^= x;
            else b ^= x;
        }
        return a < b ? new long[] {a, b} : new long[] {b, a};
    }
}
