// 132 · Jump Game
// L1/L2 canJump / furthestReach: greedy, extending the furthest reachable index while
//    scanning within it. O(n) time, O(1) space.
// L3 canReachZero: BFS over indexes i ± arr[i]. O(n).

class Solution {
public:
    bool canJump(vector<int>& nums) { return furthestReach(nums) == (int)nums.size() - 1; }

    int furthestReach(vector<int>& nums) {
        if (nums.empty()) throw invalid_argument("nums must not be empty");
        long long last = nums.size() - 1, reach = 0;
        for (long long i = 0; i <= reach && i <= last; i++) {
            reach = max(reach, i + nums[i]);
            if (reach >= last) return last;
        }
        return reach;
    }

    bool canReachZero(vector<int>& arr, int start) {
        int n = arr.size();
        if (start < 0 || start >= n) throw invalid_argument("start must be an index inside the array");
        vector<char> seen(n, 0);
        vector<int> queue = {start};
        seen[start] = 1;
        for (size_t head = 0; head < queue.size(); head++) {
            int i = queue[head];
            long long step = arr[i];
            if (step == 0) return true;
            for (long long j : {i + step, i - step})
                if (j >= 0 && j < n && !seen[j]) {
                    seen[j] = 1;
                    queue.push_back(j);
                }
        }
        return false;
    }
};
