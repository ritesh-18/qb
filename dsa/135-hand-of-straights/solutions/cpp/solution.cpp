// 135 · Hand of Straights
// Greedy from the smallest card: it must start `c` straights, where c is its count, which
// consumes c of each of the next groupSize values. Ordered map of counts: O(n log n).
// L3 formStraights records the groups in the same pass.

class Solution {
    // Calls onGroups(start, times) for each run of identical straights; false if impossible.
    static bool split(const vector<int>& hand, int groupSize, const function<void(long long, int)>& onGroups) {
        if (groupSize < 1) throw invalid_argument("groupSize must be an integer >= 1");
        if (hand.size() % groupSize != 0) return false;
        map<long long, int> counts;
        for (int v : hand) counts[v]++;
        for (auto it = counts.begin(); it != counts.end(); ++it) {
            int c = it->second;
            if (c == 0) continue;
            auto cur = it;
            for (int k = 0; k < groupSize; k++, ++cur) {
                if (cur == counts.end() || cur->first != it->first + k || cur->second < c) return false;
                cur->second -= c;
            }
            onGroups(it->first, c);
        }
        return true;
    }

public:
    bool isNStraightHand(vector<int>& hand, int groupSize) {
        return split(hand, groupSize, [](long long, int) {});
    }

    optional<vector<vector<int>>> formStraights(vector<int>& hand, int groupSize) {
        vector<vector<int>> groups;
        bool ok = split(hand, groupSize, [&](long long start, int times) {
            vector<int> g(groupSize);
            iota(g.begin(), g.end(), (int)start);
            for (int t = 0; t < times; t++) groups.push_back(g);
        });
        if (!ok) return nullopt;
        return groups;
    }
};
