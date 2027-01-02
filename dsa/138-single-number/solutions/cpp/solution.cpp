// 138 · Single Number
// L1: XOR everything; pairs cancel. O(n) time, O(1) space.
// L2 (others appear three times): bit-state machine `ones` / `twos` counting each bit mod 3.
// L3 (two singles): XOR all to get a ^ b, split the numbers by its lowest set bit, XOR each half.

class Solution {
public:
    long long singleNumber(vector<long long>& nums) {
        if (nums.empty()) throw invalid_argument("nums must not be empty");
        long long acc = 0;
        for (long long x : nums) acc ^= x;
        return acc;
    }

    long long singleNumberII(vector<long long>& nums) {
        if (nums.empty()) throw invalid_argument("nums must not be empty");
        long long ones = 0, twos = 0;
        for (long long x : nums) {
            ones = (ones ^ x) & ~twos;
            twos = (twos ^ x) & ~ones;
        }
        return ones;
    }

    vector<long long> singleNumberIII(vector<long long>& nums) {
        if (nums.size() < 2) throw invalid_argument("nums must contain at least two numbers");
        long long both = 0;
        for (long long x : nums) both ^= x;
        long long lowBit = both & -both;  // a bit where the two singles differ
        long long a = 0, b = 0;
        for (long long x : nums) (x & lowBit ? a : b) ^= x;
        if (a > b) swap(a, b);
        return {a, b};
    }
};
