// 123 · Best Time to Buy and Sell Stock with Cooldown
// L1 maxProfitCooldown: three rolling states (held / just sold / resting). O(n), O(1) space.
// L2 maxProfitGeneral: hold[i] / free[i] DP with a fee per sale and a cooldown of c days
//    (buy reads free[i - c - 1]). O(n).
// L3 bestTrades: walk the two tables backwards to recover one optimal set of trades.

class Solution {
    static pair<long long, int> readOptions(const TradeOptions& opts) {
        long long fee = opts.fee.value_or(0);
        int cooldown = opts.cooldown.value_or(1);
        if (fee < 0) throw invalid_argument("fee must be a non-negative number");
        if (cooldown < 0) throw invalid_argument("cooldown must be a non-negative integer");
        return {fee, cooldown};
    }

    static void runStates(const vector<int>& prices, long long fee, int cooldown,
                          vector<long long>& hold, vector<long long>& free) {
        int n = prices.size();
        hold.assign(n, 0);
        free.assign(n, 0);
        for (int i = 0; i < n; i++) {
            long long p = prices[i];
            long long before = i - cooldown - 1 >= 0 ? free[i - cooldown - 1] : 0;
            hold[i] = i == 0 ? -p : max(hold[i - 1], before - p);
            free[i] = i == 0 ? 0 : max(free[i - 1], hold[i - 1] + p - fee);
        }
    }

public:
    int maxProfitCooldown(vector<int>& prices) {
        long long held = LLONG_MIN / 2, sold = 0, rest = 0;
        for (int p : prices) {
            long long prevSold = sold;
            sold = held + p;
            held = max(held, rest - p);
            rest = max(rest, prevSold);
        }
        return max(sold, rest);
    }

    long long maxProfitGeneral(vector<int>& prices, TradeOptions& opts) {
        auto [fee, cooldown] = readOptions(opts);
        if (prices.empty()) return 0;
        vector<long long> hold, free;
        runStates(prices, fee, cooldown, hold, free);
        return free.back();
    }

    vector<vector<int>> bestTrades(vector<int>& prices, TradeOptions& opts) {
        auto [fee, cooldown] = readOptions(opts);
        int n = prices.size();
        if (n == 0) return {};
        vector<long long> hold, free;
        runStates(prices, fee, cooldown, hold, free);
        vector<vector<int>> trades;
        bool holding = false;
        int sellDay = -1;
        for (int i = n - 1; i >= 0;) {
            if (!holding) {
                if (i == 0) break;
                if (free[i] == free[i - 1]) {
                    i--;
                } else {
                    sellDay = i;  // sold on day i: holding at the end of day i - 1
                    holding = true;
                    i--;
                }
            } else if (i > 0 && hold[i] == hold[i - 1]) {
                i--;
            } else {
                trades.push_back({i, sellDay});  // bought on day i
                holding = false;
                i -= cooldown + 1;
            }
        }
        reverse(trades.begin(), trades.end());
        return trades;
    }
};
