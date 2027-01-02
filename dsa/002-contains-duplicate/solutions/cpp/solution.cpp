// Contains Duplicate.
// L1/L2 containsDuplicate, firstRepeated: hash set of values seen so far. O(n) time, O(n) space.
// L3 containsNearbyDuplicate: sliding window set of the last k values. O(n) time, O(k) space.
// L3 containsNearbyAlmostDuplicate: buckets of width valueDiff + 1 over the last indexDiff values.
//    O(n) time, O(indexDiff) space.

class Solution {
public:
    bool containsDuplicate(vector<int>& nums) {
        unordered_set<int> seen;
        for (int x : nums)
            if (!seen.insert(x).second) return true;
        return false;
    }

    optional<int> firstRepeated(vector<int>& nums) {
        unordered_set<int> seen;
        for (int x : nums)
            if (!seen.insert(x).second) return x;
        return nullopt;
    }

    bool containsNearbyDuplicate(vector<int>& nums, int k) {
        if (k <= 0) return false;
        unordered_set<int> window;
        for (int i = 0; i < (int)nums.size(); i++) {
            if (!window.insert(nums[i]).second) return true;
            if ((int)window.size() > k) window.erase(nums[i - k]);
        }
        return false;
    }

    bool containsNearbyAlmostDuplicate(vector<int>& nums, int indexDiff, int valueDiff) {
        if (indexDiff <= 0 || valueDiff < 0) return false;
        long long width = (long long)valueDiff + 1;
        // Floor division, so negative values land in the right bucket.
        auto bucketOf = [&](long long x) { return x >= 0 ? x / width : (x + 1) / width - 1; };
        unordered_map<long long, long long> buckets;  // bucket id -> the one value in it

        for (int i = 0; i < (int)nums.size(); i++) {
            long long x = nums[i];
            long long b = bucketOf(x);
            if (buckets.count(b)) return true;
            auto left = buckets.find(b - 1);
            if (left != buckets.end() && x - left->second <= valueDiff) return true;
            auto right = buckets.find(b + 1);
            if (right != buckets.end() && right->second - x <= valueDiff) return true;
            buckets[b] = x;
            if (i >= indexDiff) buckets.erase(bucketOf(nums[i - indexDiff]));
        }
        return false;
    }
};
