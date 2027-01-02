// Largest Rectangle in Histogram (monotonic stack).
// L1/L2 largestRectangleArea: a stack of bars with increasing heights; when a shorter bar arrives, the
//    popped bar's rectangle spans between the new top and the current index. A height-0 sentinel at
//    the end flushes the stack. O(n) time, O(n) space.
// L3 maximalRectangle: per row, heights[c] = consecutive 1s ending here; run the histogram on each row.
//    O(rows * cols).

namespace {

long long largestArea(const vector<int>& heights) {
    int n = heights.size();
    vector<int> stack;
    long long best = 0;
    for (int i = 0; i <= n; i++) {
        int h = i == n ? 0 : heights[i];
        while (!stack.empty() && heights[stack.back()] >= h) {
            long long height = heights[stack.back()];
            stack.pop_back();
            int left = stack.empty() ? -1 : stack.back();  // first shorter bar on the left
            best = max(best, height * (i - left - 1));
        }
        stack.push_back(i);
    }
    return best;
}

}  // namespace

class Solution {
public:
    long long largestRectangleArea(vector<int>& heights) { return largestArea(heights); }

    int maximalRectangle(vector<vector<int>>& grid) {
        if (grid.empty()) return 0;
        size_t cols = grid[0].size();
        vector<int> heights(cols, 0);
        long long best = 0;
        for (auto& row : grid) {
            if (row.size() != cols) throw invalid_argument("grid rows must all have the same length");
            for (size_t c = 0; c < cols; c++) heights[c] = row[c] == 1 ? heights[c] + 1 : 0;
            best = max(best, largestArea(heights));
        }
        return (int)best;
    }
};
