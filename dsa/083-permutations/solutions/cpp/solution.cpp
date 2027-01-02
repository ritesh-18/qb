// 083 · Permutations
// L1 permute: backtracking with a used[] mask. O(n · n!).
// L2 nextPermutation: find the pivot from the right, swap with the rightmost bigger
//    element, reverse the suffix. O(n) time, O(1) space, in place.
// L3 permuteUnique: sort, and skip a value whose equal left neighbour is not in use. O(n · n!).

class Solution {
public:
    vector<vector<int>> permute(vector<int>& nums) {
        if (unordered_set<int>(nums.begin(), nums.end()).size() != nums.size())
            throw invalid_argument("permute: nums must be distinct");
        int n = nums.size();
        vector<vector<int>> out;
        vector<int> cur;
        vector<bool> used(n, false);
        function<void()> go = [&] {
            if ((int)cur.size() == n) {
                out.push_back(cur);
                return;
            }
            for (int i = 0; i < n; i++) {
                if (used[i]) continue;
                used[i] = true;
                cur.push_back(nums[i]);
                go();
                cur.pop_back();
                used[i] = false;
            }
        };
        go();
        return out;
    }

    void nextPermutation(vector<int>& nums) {
        int i = (int)nums.size() - 2;
        while (i >= 0 && nums[i] >= nums[i + 1]) i--;
        if (i >= 0) {
            int j = nums.size() - 1;
            while (nums[j] <= nums[i]) j--;
            swap(nums[i], nums[j]);
        }
        reverse(nums.begin() + (i + 1), nums.end());
    }

    vector<vector<int>> permuteUnique(vector<int>& nums) {
        vector<int> sorted = nums;
        sort(sorted.begin(), sorted.end());
        int n = sorted.size();
        vector<vector<int>> out;
        vector<int> cur;
        vector<bool> used(n, false);
        function<void()> go = [&] {
            if ((int)cur.size() == n) {
                out.push_back(cur);
                return;
            }
            for (int i = 0; i < n; i++) {
                if (used[i]) continue;
                // An identical copy just before us is unused: this branch was already explored.
                if (i > 0 && sorted[i] == sorted[i - 1] && !used[i - 1]) continue;
                used[i] = true;
                cur.push_back(sorted[i]);
                go();
                cur.pop_back();
                used[i] = false;
            }
        };
        go();
        return out;
    }
};
