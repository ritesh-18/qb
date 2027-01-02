// 077 · Merge Intervals
// L1/L2 merge: sort a copy by start, then extend or open blocks in one pass. O(n log n) time.
// L3 intervalIntersection: two pointers over both sorted lists. O(m + n) time.

class Solution {
public:
    vector<vector<int>> merge(vector<vector<int>>& intervals) {
        for (auto& iv : intervals)
            if (iv[0] > iv[1]) throw invalid_argument("invalid interval");
        vector<vector<int>> sorted = intervals;  // the caller's list stays as it was
        sort(sorted.begin(), sorted.end(),
             [](const vector<int>& x, const vector<int>& y) { return x[0] < y[0]; });
        vector<vector<int>> out;
        for (auto& iv : sorted) {
            if (!out.empty() && iv[0] <= out.back()[1]) {
                // Overlaps or touches the current block: extend it.
                out.back()[1] = max(out.back()[1], iv[1]);
            } else {
                out.push_back({iv[0], iv[1]});
            }
        }
        return out;
    }

    vector<vector<int>> intervalIntersection(vector<vector<int>>& a, vector<vector<int>>& b) {
        vector<vector<int>> out;
        size_t i = 0, j = 0;
        while (i < a.size() && j < b.size()) {
            int lo = max(a[i][0], b[j][0]);
            int hi = min(a[i][1], b[j][1]);
            if (lo <= hi) out.push_back({lo, hi});
            // The interval that ends first can't meet anything later in the other list.
            if (a[i][1] < b[j][1]) i++;
            else j++;
        }
        return out;
    }
};
