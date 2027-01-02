// Longest Consecutive Sequence.
// L1/L2/L3 longestConsecutive, longestConsecutiveRun: hash set of the values; only start walking from
//    a value whose predecessor is absent, iterating the set (not the array) so duplicates cost nothing.
//    O(n) time, O(n) space.
// L3 ConsecutiveTracker: boundary map value -> length of its run; only the two ends of a run are kept
//    accurate. add O(1), longest O(1).

namespace {

// [start, length] of the longest run (smallest start on ties), or nullopt if empty.
optional<pair<long long, int>> bestRun(const vector<int>& nums) {
    unordered_set<long long> set(nums.begin(), nums.end());
    optional<pair<long long, int>> best;
    for (long long x : set) {
        if (set.count(x - 1)) continue;  // not the first value of its run
        int len = 1;
        while (set.count(x + len)) len++;
        if (!best || len > best->second || (len == best->second && x < best->first)) best = {{x, len}};
    }
    return best;
}

}  // namespace

class Solution {
public:
    int longestConsecutive(vector<int>& nums) {
        auto best = bestRun(nums);
        return best ? best->second : 0;
    }

    vector<int> longestConsecutiveRun(vector<int>& nums) {
        auto best = bestRun(nums);
        if (!best) return {};
        vector<int> run(best->second);
        for (int i = 0; i < best->second; i++) run[i] = (int)(best->first + i);
        return run;
    }
};

class ConsecutiveTracker {
    unordered_map<long long, int> runLength;
    int best = 0;

    int lengthAt(long long x) const {
        auto it = runLength.find(x);
        return it == runLength.end() ? 0 : it->second;
    }

public:
    ConsecutiveTracker() {}

    void add(int x) {
        if (runLength.count(x)) return;
        int left = lengthAt((long long)x - 1);   // run ending at x - 1
        int right = lengthAt((long long)x + 1);  // run starting at x + 1
        int len = left + 1 + right;
        runLength[x] = len;
        runLength[(long long)x - left] = len;   // new left end
        runLength[(long long)x + right] = len;  // new right end
        best = max(best, len);
    }

    int longest() { return best; }
};
