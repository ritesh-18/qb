// 078 · Insert Interval
// L1 insert: one pass in three phases (before / overlapping / after). O(n) time.
// L2 insertMany: sort only the new intervals (m log m), then merge the two sorted lists. O(n + m log m).
// L3 RangeModule: an ordered map start -> end of disjoint, non-adjacent half-open ranges.
//    addRange / removeRange amortized O(log n), queryRange O(log n).

class Solution {
    static void checkClosed(const vector<int>& iv) {
        if (iv[0] > iv[1]) throw invalid_argument("invalid interval");
    }

public:
    vector<vector<int>> insert(vector<vector<int>>& intervals, vector<int>& newInterval) {
        checkClosed(newInterval);
        vector<vector<int>> out;
        int s = newInterval[0], e = newInterval[1];
        size_t i = 0, n = intervals.size();
        while (i < n && intervals[i][1] < s) out.push_back(intervals[i++]);
        while (i < n && intervals[i][0] <= e) {
            s = min(s, intervals[i][0]);
            e = max(e, intervals[i][1]);
            i++;
        }
        out.push_back({s, e});
        while (i < n) out.push_back(intervals[i++]);
        return out;
    }

    vector<vector<int>> insertMany(vector<vector<int>>& intervals, vector<vector<int>>& newIntervals) {
        for (auto& iv : newIntervals) checkClosed(iv);
        vector<vector<int>> extra = newIntervals;
        sort(extra.begin(), extra.end(),
             [](const vector<int>& x, const vector<int>& y) { return x[0] < y[0]; });
        vector<vector<int>> out;
        auto take = [&](const vector<int>& iv) {
            if (!out.empty() && iv[0] <= out.back()[1]) out.back()[1] = max(out.back()[1], iv[1]);
            else out.push_back({iv[0], iv[1]});
        };
        size_t i = 0, j = 0;
        while (i < intervals.size() || j < extra.size()) {
            if (j >= extra.size() || (i < intervals.size() && intervals[i][0] <= extra[j][0]))
                take(intervals[i++]);
            else
                take(extra[j++]);
        }
        return out;
    }
};

class RangeModule {
    map<int, int> m;  // start -> end, half-open, disjoint and never adjacent

    static void check(int left, int right) {
        if (!(left < right)) throw invalid_argument("need left < right");
    }

public:
    RangeModule() {}

    void addRange(int left, int right) {
        check(left, right);
        // First range that could overlap or touch [left, right): the one starting at or before left.
        auto it = m.upper_bound(left);
        if (it != m.begin() && prev(it)->second >= left) --it;
        while (it != m.end() && it->first <= right) {
            left = min(left, it->first);
            right = max(right, it->second);
            it = m.erase(it);
        }
        m[left] = right;
    }

    void removeRange(int left, int right) {
        check(left, right);
        auto it = m.upper_bound(left);
        if (it != m.begin() && prev(it)->second > left) --it;
        vector<pair<int, int>> keep;
        while (it != m.end() && it->first < right) {
            auto [s, e] = *it;
            if (s < left) keep.push_back({s, left});   // piece sticking out on the left
            if (e > right) keep.push_back({right, e}); // piece sticking out on the right
            it = m.erase(it);
        }
        for (auto& [s, e] : keep) m[s] = e;
    }

    bool queryRange(int left, int right) {
        check(left, right);
        auto it = m.upper_bound(left);
        if (it == m.begin()) return false;
        --it;  // the only range that can contain left
        return it->first <= left && right <= it->second;
    }

    vector<vector<int>> ranges() {
        vector<vector<int>> out;
        for (auto& [s, e] : m) out.push_back({s, e});
        return out;
    }
};
