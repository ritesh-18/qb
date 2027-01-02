// 133 · Jump Game II
// Greedy BFS by layers: every index up to layerEnd is reachable in `jumps` jumps; the
// next layer ends at the furthest index reachable from this one. O(n) time, O(1) space.
// L3 jumpPath: in each layer, jump from the index that reaches furthest.

class Solution {
public:
    int minJumps(vector<int>& nums) {
        if (nums.empty()) throw invalid_argument("nums must not be empty");
        long long last = nums.size() - 1, layerEnd = 0, furthest = 0;
        int jumps = 0;
        for (long long i = 0; i < last; i++) {
            furthest = max(furthest, i + nums[i]);
            if (i == layerEnd) {
                if (furthest <= i) return -1;  // the next layer is empty: stuck
                jumps++;
                layerEnd = furthest;
                if (layerEnd >= last) return jumps;
            }
        }
        return jumps;  // only reached when there is a single element
    }

    optional<vector<int>> jumpPath(vector<int>& nums) {
        if (nums.empty()) throw invalid_argument("nums must not be empty");
        int last = nums.size() - 1;
        if (last == 0) return vector<int>{0};
        vector<int> path;
        long long layerEnd = 0, furthest = 0;
        int bestIndex = 0;
        for (int i = 0; i < last; i++) {
            if (i + (long long)nums[i] > furthest) {
                furthest = i + (long long)nums[i];
                bestIndex = i;
            }
            if (i == layerEnd) {
                if (furthest <= i) return nullopt;
                path.push_back(bestIndex);
                layerEnd = furthest;
                if (layerEnd >= last) break;
            }
        }
        path.push_back(last);
        return path;
    }
};
