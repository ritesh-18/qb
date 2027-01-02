// 079 · Non-overlapping Intervals
// Greedy by earliest end: the interval that finishes first leaves the most room.
// L1/L2 eraseOverlapIntervals, L3 maxNonOverlappingSet and findMinArrowShots: O(n log n) time.

class Solution {
    static void checkHalfOpen(const vector<vector<int>>& intervals) {
        for (auto& iv : intervals)
            if (!(iv[0] < iv[1])) throw invalid_argument("invalid interval: need start < end");
    }

    // Indexes kept by the greedy, in the order they were chosen.
    static vector<int> greedyKeep(const vector<vector<int>>& intervals) {
        vector<int> order(intervals.size());
        iota(order.begin(), order.end(), 0);
        stable_sort(order.begin(), order.end(),
                    [&](int a, int b) { return intervals[a][1] < intervals[b][1]; });
        vector<int> kept;
        long long lastEnd = LLONG_MIN;
        for (int i : order) {
            if (intervals[i][0] >= lastEnd) {  // half-open: touching is fine
                kept.push_back(i);
                lastEnd = intervals[i][1];
            }
        }
        return kept;
    }

public:
    int eraseOverlapIntervals(vector<vector<int>>& intervals) {
        checkHalfOpen(intervals);
        return intervals.size() - greedyKeep(intervals).size();
    }

    vector<int> maxNonOverlappingSet(vector<vector<int>>& intervals) {
        checkHalfOpen(intervals);
        vector<int> kept = greedyKeep(intervals);
        sort(kept.begin(), kept.end());
        return kept;
    }

    // Closed intervals: shoot at the end of the balloon that ends first.
    int findMinArrowShots(vector<vector<int>>& points) {
        for (auto& p : points)
            if (p[0] > p[1]) throw invalid_argument("invalid balloon");
        vector<vector<int>> sorted = points;
        sort(sorted.begin(), sorted.end(),
             [](const vector<int>& a, const vector<int>& b) { return a[1] < b[1]; });
        int arrows = 0;
        long long arrowAt = LLONG_MIN;
        for (auto& p : sorted) {
            if (p[0] > arrowAt) {
                arrows++;
                arrowAt = p[1];
            }
        }
        return arrows;
    }
};
