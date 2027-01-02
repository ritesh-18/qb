// 105 · Cheapest Flights Within K Stops
// L1/L2: Bellman-Ford limited to k + 1 rounds; each round reads only the previous round,
//    so one round never chains two flights. O(min(k, n) · E).
// L3: one more dimension, best[c][city] = cheapest price having used c coupons
//    (a coupon halves one fare, rounded down). O(k · coupons · E).

class Solution {
    static constexpr long long INF = LLONG_MAX / 4;

    static void validate(int n, const vector<vector<int>>& flights, int src, int dst, int k) {
        if (n < 1) throw invalid_argument("n must be a positive integer");
        auto city = [&](int x) {
            if (x < 0 || x >= n) throw invalid_argument("city is out of range");
        };
        city(src);
        city(dst);
        if (k < 0) throw invalid_argument("k must be a non-negative integer");
        for (auto& f : flights) {
            city(f[0]);
            city(f[1]);
            if (f[2] < 0) throw invalid_argument("price must be a non-negative integer");
        }
    }

public:
    int findCheapestPrice(int n, vector<vector<int>>& flights, int src, int dst, int k) {
        validate(n, flights, src, dst, k);
        vector<long long> prev(n, INF);
        prev[src] = 0;
        int rounds = min(k + 1, n - 1);  // a cheapest route never needs more than n - 1 flights
        for (int r = 0; r < rounds; r++) {
            vector<long long> cur = prev;
            bool changed = false;
            for (auto& f : flights) {
                if (prev[f[0]] == INF) continue;
                long long cand = prev[f[0]] + f[2];
                if (cand < cur[f[1]]) {
                    cur[f[1]] = cand;
                    changed = true;
                }
            }
            prev = move(cur);
            if (!changed) break;  // nothing improved, so later rounds can't either
        }
        return prev[dst] == INF ? -1 : (int)prev[dst];
    }

    int findCheapestPriceWithCoupons(int n, vector<vector<int>>& flights, int src, int dst, int k, int coupons) {
        validate(n, flights, src, dst, k);
        if (coupons < 0) throw invalid_argument("coupons must be a non-negative integer");
        int C = min(coupons, k + 1);  // can't use more coupons than flights
        vector<vector<long long>> prev(C + 1, vector<long long>(n, INF));
        prev[0][src] = 0;
        for (int r = 0; r < k + 1; r++) {
            auto cur = prev;
            bool changed = false;
            for (int c = 0; c <= C; c++)
                for (auto& f : flights) {
                    long long base = prev[c][f[0]];
                    if (base == INF) continue;
                    if (base + f[2] < cur[c][f[1]]) {
                        cur[c][f[1]] = base + f[2];
                        changed = true;
                    }
                    if (c < C && base + f[2] / 2 < cur[c + 1][f[1]]) {
                        cur[c + 1][f[1]] = base + f[2] / 2;
                        changed = true;
                    }
                }
            prev = move(cur);
            if (!changed) break;
        }
        long long best = INF;
        for (int c = 0; c <= C; c++) best = min(best, prev[c][dst]);
        return best == INF ? -1 : (int)best;
    }
};
