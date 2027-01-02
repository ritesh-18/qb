// Max Consecutive Ones III.
// L1/L2 longestOnes, L3 bestFlips: sliding window with at most k zeros, keeping the leftmost longest.
//    O(n) time, O(1) space (plus the output).
// L3 OnesStream: remember only the positions of the last k + 1 zeros in a ring buffer. push O(1),
//    O(k) memory for an endless stream.

namespace {

void checkK(int k) {
    if (k < 0) throw invalid_argument("k must be a non-negative integer");
}

// [start, length] of the leftmost longest window with at most k zeros.
pair<int, int> bestWindow(const vector<int>& nums, int k) {
    int left = 0, zeros = 0, bestStart = 0, bestLen = 0;
    for (int right = 0; right < (int)nums.size(); right++) {
        if (nums[right] == 0) zeros++;
        while (zeros > k)
            if (nums[left++] == 0) zeros--;
        if (right - left + 1 > bestLen) {
            bestLen = right - left + 1;
            bestStart = left;
        }
    }
    return {bestStart, bestLen};
}

}  // namespace

class Solution {
public:
    int longestOnes(vector<int>& nums, int k) {
        checkK(k);
        return bestWindow(nums, k).second;
    }

    vector<int> bestFlips(vector<int>& nums, int k) {
        checkK(k);
        auto [start, len] = bestWindow(nums, k);
        vector<int> flips;
        for (int i = start; i < start + len; i++)
            if (nums[i] == 0) flips.push_back(i);
        return flips;
    }
};

class OnesStream {
    int k;
    vector<long long> zeros;  // ring buffer of recent zero positions
    int zHead = 0, zCount = 0;
    long long count = 0;      // bits seen so far
    long long left = 0;       // start of the current window
    long long best = 0;

public:
    OnesStream(int k) : k(k) {
        checkK(k);
        zeros.assign(k + 1, 0);
    }

    int push(int bit) {
        if (bit != 0 && bit != 1) throw invalid_argument("bit must be 0 or 1");
        long long pos = count++;
        if (bit == 0) {
            int cap = k + 1;
            zeros[(zHead + zCount) % cap] = pos;
            if (++zCount > k) {
                // Too many zeros: the window must start after the oldest one.
                left = zeros[zHead] + 1;
                zHead = (zHead + 1) % cap;
                zCount--;
            }
        }
        best = max(best, pos - left + 1);
        return (int)best;
    }
};
