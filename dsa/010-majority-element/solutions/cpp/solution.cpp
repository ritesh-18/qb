// Majority Element.
// L2 boyerMooreCandidate: Boyer-Moore voting pass. O(n) time, O(1) space.
// L1/L2 majorityElement: candidate pass + verification pass. O(n) time, O(1) space.
// L3 majorityElementsK: Misra-Gries with k-1 counters, then verify the survivors. O(n k) time, O(k) space.

class Solution {
public:
    optional<int> boyerMooreCandidate(vector<int>& nums) {
        optional<int> candidate;
        int count = 0;
        for (int x : nums) {
            if (count == 0) {
                candidate = x;
                count = 1;
            } else if (x == *candidate) count++;
            else count--;
        }
        return candidate;
    }

    optional<int> majorityElement(vector<int>& nums) {
        auto candidate = boyerMooreCandidate(nums);
        if (!candidate) return nullopt;
        // The candidate is only guaranteed correct IF a majority exists.
        long long count = std::count(nums.begin(), nums.end(), *candidate);
        return count * 2 > (long long)nums.size() ? candidate : nullopt;
    }

    vector<int> majorityElementsK(vector<int>& nums, int k) {
        if (k < 2) throw invalid_argument("k must be an integer >= 2, got " + to_string(k));
        unordered_map<int, int> counters;
        for (int x : nums) {
            auto it = counters.find(x);
            if (it != counters.end()) it->second++;
            else if ((int)counters.size() < k - 1) counters[x] = 1;
            else {
                // No free slot: cancel k distinct values at once.
                for (auto c = counters.begin(); c != counters.end();)
                    c = --c->second == 0 ? counters.erase(c) : next(c);
            }
        }

        // The survivors are only candidates: count them for real.
        unordered_map<int, long long> actual;
        for (auto& [y, _] : counters) actual[y] = 0;
        for (int x : nums) {
            auto it = actual.find(x);
            if (it != actual.end()) it->second++;
        }
        vector<int> out;
        for (auto& [y, c] : actual)
            if (c * k > (long long)nums.size()) out.push_back(y);
        sort(out.begin(), out.end());
        return out;
    }
};
