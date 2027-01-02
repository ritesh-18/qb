// 139 · Counting Bits
// L1 countBits: ans[i] = ans[i >> 1] + (i & 1). O(n).
// L2 totalSetBits: for each bit, count full on/off cycles in 0..n plus the partial one. O(log n).
// L3 totalHammingDistance: per bit, ones · zeros pairs differ there. O(30 · n).

class Solution {
public:
    vector<int> countBits(int n) {
        if (n < 0 || n > 10'000'000) throw invalid_argument("n must be an integer from 0 to 10^7");
        vector<int> ans(n + 1, 0);
        for (int i = 1; i <= n; i++) ans[i] = ans[i >> 1] + (i & 1);
        return ans;
    }

    long long totalSetBits(long long n) {
        if (n < 0 || n > (1LL << 40)) throw invalid_argument("n must be an integer from 0 to 2^40");
        long long count = n + 1, total = 0;  // numbers in 0..n
        for (long long half = 1; half <= n; half *= 2) {
            long long cycle = half * 2;
            total += count / cycle * half + max(0LL, count % cycle - half);
        }
        return total;
    }

    long long totalHammingDistance(vector<int>& nums) {
        long long n = nums.size(), total = 0;
        for (int bit = 0; bit < 31; bit++) {
            long long ones = 0;
            for (int x : nums) ones += (x >> bit) & 1;
            total += ones * (n - ones);
        }
        return total;
    }
};
