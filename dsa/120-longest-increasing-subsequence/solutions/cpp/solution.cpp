// 120 · Longest Increasing Subsequence
// L1/L2 lengthOfLIS: patience sorting; tails[k] = smallest tail of an increasing run of
//    length k + 1, updated by binary search. O(n log n).
// L3 longestIncreasingSubsequence: the same, with parent links to rebuild one LIS.
//    countLIS: len[i] / cnt[i] DP over all pairs. O(n²).

class Solution {
public:
    int lengthOfLIS(vector<int>& nums) {
        vector<int> tails;
        for (int x : nums) {
            auto it = lower_bound(tails.begin(), tails.end(), x);
            if (it == tails.end()) tails.push_back(x);
            else *it = x;
        }
        return tails.size();
    }

    vector<int> longestIncreasingSubsequence(vector<int>& nums) {
        int n = nums.size();
        vector<int> tailVal, tailIdx, parent(n, -1);
        for (int i = 0; i < n; i++) {
            int k = lower_bound(tailVal.begin(), tailVal.end(), nums[i]) - tailVal.begin();
            if (k > 0) parent[i] = tailIdx[k - 1];
            if (k == (int)tailVal.size()) {
                tailVal.push_back(nums[i]);
                tailIdx.push_back(i);
            } else {
                tailVal[k] = nums[i];
                tailIdx[k] = i;
            }
        }
        int len = tailVal.size();
        vector<int> out(len);
        for (int k = len - 1, cur = len ? tailIdx[len - 1] : -1; k >= 0; k--, cur = parent[cur]) out[k] = nums[cur];
        return out;
    }

    long long countLIS(vector<int>& nums) {
        int n = nums.size();
        if (n == 0) return 0;
        vector<int> len(n, 1);        // LIS length ending at i
        vector<long long> cnt(n, 1);  // number of such subsequences
        for (int i = 0; i < n; i++)
            for (int j = 0; j < i; j++) {
                if (nums[j] >= nums[i]) continue;
                if (len[j] + 1 > len[i]) {
                    len[i] = len[j] + 1;
                    cnt[i] = cnt[j];
                } else if (len[j] + 1 == len[i]) {
                    cnt[i] += cnt[j];
                }
            }
        int best = *max_element(len.begin(), len.end());
        long long total = 0;
        for (int i = 0; i < n; i++)
            if (len[i] == best) total += cnt[i];
        return total;
    }
};
