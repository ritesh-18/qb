// 129 · Edit Distance
// L1 minDistance: Levenshtein DP with two rolling rows over the shorter string.
//    O(m · n) time, O(min(m, n)) space.
// L2 withinDistance: only the diagonal band |i - j| <= k can stay within k, so compute
//    just that band, capping values at k + 1 and stopping once a whole row exceeds k.
//    O(min(m, n) · k).

class Solution {
public:
    int minDistance(string& a, string& b) {
        const string& longer = a.size() >= b.size() ? a : b;
        const string& shorter = a.size() >= b.size() ? b : a;  // distance is symmetric
        int n = shorter.size();
        vector<int> prev(n + 1), cur(n + 1);
        iota(prev.begin(), prev.end(), 0);
        for (size_t i = 1; i <= longer.size(); i++) {
            cur[0] = i;
            for (int j = 1; j <= n; j++)
                cur[j] = longer[i - 1] == shorter[j - 1] ? prev[j - 1]
                                                         : 1 + min({prev[j - 1], prev[j], cur[j - 1]});  // replace, delete, insert
            swap(prev, cur);
        }
        return prev[n];
    }

    bool withinDistance(string& a, string& b, int k) {
        if (k < 0) throw invalid_argument("k must be a non-negative integer");
        int m = a.size(), n = b.size();
        if (abs(m - n) > k) return false;
        // Band index d stands for column j = i + d - k.
        int width = 2 * k + 1, CAP = k + 1;  // anything above k is as good as "too far"
        vector<int> prev(width, CAP), cur(width, CAP);
        for (int d = k; d < width && d - k <= n; d++) prev[d] = d - k;  // D(0, j) = j
        for (int i = 1; i <= m; i++) {
            fill(cur.begin(), cur.end(), CAP);
            int rowMin = CAP;
            for (int d = 0; d < width; d++) {
                int j = i + d - k;
                if (j < 0) continue;
                if (j > n) break;
                int v;
                if (j == 0) {
                    v = i;
                } else {
                    v = prev[d] + (a[i - 1] == b[j - 1] ? 0 : 1);       // D(i-1, j-1)
                    if (d + 1 < width) v = min(v, 1 + prev[d + 1]);      // D(i-1, j): delete
                    if (d > 0) v = min(v, 1 + cur[d - 1]);               // D(i, j-1): insert
                }
                cur[d] = min(v, CAP);
                rowMin = min(rowMin, cur[d]);
            }
            if (rowMin > k) return false;  // every path already costs more than k
            swap(prev, cur);
        }
        return prev[n - m + k] <= k;
    }
};
