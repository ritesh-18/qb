// Sliding Window Maximum (monotonic deques).
// L1/L2 maxSlidingWindow: deque of indices with strictly decreasing values; the front is the window
//    max. O(n) time, O(k) space.
// L3 SlidingWindowMax: the same deque over a stream of (sequence number, value). push amortised O(1).
// L3 longestSubarrayWithinLimit: variable window with a max-deque and a min-deque. O(n).

namespace {

void checkK(int k) {
    if (k < 1) throw invalid_argument("k must be a positive integer");
}

}  // namespace

class Solution {
public:
    vector<int> maxSlidingWindow(vector<int>& nums, int k) {
        checkK(k);
        int n = nums.size();
        if (k > n) return {};
        deque<int> dq;
        vector<int> out;
        out.reserve(n - k + 1);
        for (int i = 0; i < n; i++) {
            // Smaller values to the left of nums[i] can never be a max again.
            while (!dq.empty() && nums[dq.back()] <= nums[i]) dq.pop_back();
            dq.push_back(i);
            if (dq.front() <= i - k) dq.pop_front();  // slid out of the window
            if (i >= k - 1) out.push_back(nums[dq.front()]);
        }
        return out;
    }

    int longestSubarrayWithinLimit(vector<int>& nums, int limit) {
        if (limit < 0) throw invalid_argument("limit must be a non-negative number");
        deque<int> maxDq, minDq;  // indices; values decreasing / increasing
        int left = 0, best = 0;
        for (int right = 0; right < (int)nums.size(); right++) {
            while (!maxDq.empty() && nums[maxDq.back()] <= nums[right]) maxDq.pop_back();
            while (!minDq.empty() && nums[minDq.back()] >= nums[right]) minDq.pop_back();
            maxDq.push_back(right);
            minDq.push_back(right);
            while ((long long)nums[maxDq.front()] - nums[minDq.front()] > limit) {
                left++;
                if (maxDq.front() < left) maxDq.pop_front();
                if (minDq.front() < left) minDq.pop_front();
            }
            best = max(best, right - left + 1);
        }
        return best;
    }
};

class SlidingWindowMax {
    long long k;
    long long count = 0;
    deque<pair<long long, int>> dq;  // (sequence number, value), values strictly decreasing

public:
    SlidingWindowMax(int k) : k(k) { checkK(k); }

    int push(int x) {
        while (!dq.empty() && dq.back().second <= x) dq.pop_back();
        dq.push_back({count++, x});
        while (dq.front().first < count - k) dq.pop_front();
        return dq.front().second;
    }

    optional<int> max() {
        if (dq.empty()) return nullopt;
        return dq.front().second;
    }
};
