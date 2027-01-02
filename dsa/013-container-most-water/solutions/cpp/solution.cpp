// Container With Most Water.
// All levels: two pointers from the widest container, always moving the shorter side inwards
// (the shorter line can't do better with any narrower partner). O(n) time, O(1) space.
// L3 maxAreaPositioned: the same argument holds for any widths that shrink as the pointers move in.

class Solution {
public:
    long long maxArea(vector<int>& heights) {
        int i = 0, j = (int)heights.size() - 1;
        long long best = 0;
        while (i < j) {
            best = max(best, (long long)min(heights[i], heights[j]) * (j - i));
            if (heights[i] < heights[j]) i++;
            else j--;
        }
        return best;
    }

    optional<vector<int>> maxAreaPair(vector<int>& heights) {
        if (heights.size() < 2) return nullopt;
        int i = 0, j = (int)heights.size() - 1;
        long long best = -1;
        vector<int> pair{0, 1};
        while (i < j) {
            long long area = (long long)min(heights[i], heights[j]) * (j - i);
            if (area > best) {
                best = area;
                pair = {i, j};
            }
            if (heights[i] < heights[j]) i++;
            else j--;
        }
        return pair;
    }

    int maxAreaPositioned(vector<int>& xs, vector<int>& heights) {
        if (xs.size() != heights.size()) throw invalid_argument("xs and heights must have the same length");
        for (size_t k = 1; k < xs.size(); k++)
            if (xs[k] <= xs[k - 1]) throw invalid_argument("xs must be strictly increasing");
        int i = 0, j = (int)heights.size() - 1;
        long long best = 0;
        while (i < j) {
            best = max(best, (long long)min(heights[i], heights[j]) * ((long long)xs[j] - xs[i]));
            if (heights[i] < heights[j]) i++;
            else j--;
        }
        return (int)best;
    }
};
