// 130 · Burst Balloons
// Interval DP on the padded array [1, ...nums, 1]: best[l][r] = max coins from bursting
// everything strictly between l and r, choosing k as the LAST balloon burst there.
// O(n³) time, O(n²) space.
// L3 burstOrder: rebuild the order from the recorded choices with an explicit stack.

class Solution {
    static void solve(const vector<int>& nums, vector<long long>& best, vector<int>& last, int& N) {
        for (int x : nums)
            if (x < 0) throw invalid_argument("balloon values must be non-negative integers");
        vector<long long> v;
        v.reserve(nums.size() + 2);
        v.push_back(1);
        for (int x : nums) v.push_back(x);
        v.push_back(1);
        N = v.size();
        best.assign((size_t)N * N, 0);
        last.assign((size_t)N * N, -1);
        for (int gap = 2; gap < N; gap++)
            for (int l = 0; l + gap < N; l++) {
                int r = l + gap, arg = -1;
                long long edge = v[l] * v[r], top = -1;
                for (int k = l + 1; k < r; k++) {
                    long long total = best[l * N + k] + best[k * N + r] + edge * v[k];
                    if (total > top) {
                        top = total;
                        arg = k;
                    }
                }
                best[l * N + r] = top;
                last[l * N + r] = arg;
            }
    }

public:
    int maxCoins(vector<int>& nums) {
        vector<long long> best;
        vector<int> last;
        int N;
        solve(nums, best, last, N);
        return best[N - 1];
    }

    vector<int> burstOrder(vector<int>& nums) {
        vector<long long> best;
        vector<int> last;
        int N;
        solve(nums, best, last, N);
        vector<int> order;
        vector<tuple<int, int, bool>> stack = {{0, N - 1, false}};
        while (!stack.empty()) {
            auto [l, r, emit] = stack.back();
            stack.pop_back();
            if (r - l < 2) continue;
            int k = last[l * N + r];
            if (emit) {
                order.push_back(k - 1);  // padded index -> original index
                continue;
            }
            stack.push_back({l, r, true});  // runs after both halves
            stack.push_back({k, r, false});
            stack.push_back({l, k, false});  // popped first
        }
        return order;
    }
};
