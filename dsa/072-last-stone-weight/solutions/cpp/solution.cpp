// Last Stone Weight.
// L1/L2 lastStoneWeight: max-heap (built in O(n)); smash the two heaviest until at most one is left.
//    O(n log n).
// L3 lastStoneWeightII: every final weight is |sum(A) - sum(B)| for a split into two groups, and every
//    split is reachable, so find the subset sum closest to total / 2 with a 0/1 knapsack bitset.
//    O(n * total) time, O(total) space.

namespace {

void checkStones(const vector<int>& stones) {
    for (int s : stones)
        if (s < 1) throw RangeError("invalid stone weight: " + to_string(s));
}

}  // namespace

class Solution {
public:
    int lastStoneWeight(vector<int>& stones) {
        checkStones(stones);
        priority_queue<int> heap(stones.begin(), stones.end());
        while (heap.size() > 1) {
            int y = heap.top();
            heap.pop();
            int x = heap.top();
            heap.pop();
            if (y != x) heap.push(y - x);
        }
        return heap.empty() ? 0 : heap.top();
    }

    int lastStoneWeightII(vector<int>& stones) {
        checkStones(stones);
        long long total = accumulate(stones.begin(), stones.end(), 0LL);
        long long half = total / 2;
        vector<char> reachable(half + 1, 0);
        reachable[0] = 1;
        for (int s : stones)
            for (long long sum = half; sum >= s; sum--)  // downwards: each stone used at most once
                if (reachable[sum - s]) reachable[sum] = 1;
        for (long long sum = half; sum >= 0; sum--)
            if (reachable[sum]) return int(total - 2 * sum);
        return (int)total;  // unreachable: sum 0 is always reachable
    }
};
