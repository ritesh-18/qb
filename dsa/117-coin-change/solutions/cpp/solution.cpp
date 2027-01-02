// 117 · Coin Change
// L1/L2 coinChange: min[a] = 1 + min over coins of min[a - c]. O(amount · coins).
// L3 coinChangePlan: walk the same table back to list the coins (largest first).
//    countCombinations: unbounded-knapsack counting with the coin loop outside, so each
//    combination is counted once regardless of order. O(amount · coins).

class Solution {
    static constexpr int INF = INT_MAX;

    static vector<int> validate(const vector<int>& coins, int amount) {
        if (amount < 0) throw invalid_argument("amount must be a non-negative integer");
        for (int c : coins)
            if (c < 1) throw invalid_argument("coins must be positive integers");
        vector<int> unique_ = coins;
        sort(unique_.begin(), unique_.end());
        unique_.erase(unique(unique_.begin(), unique_.end()), unique_.end());
        return unique_;
    }

    static vector<int> minTable(const vector<int>& coins, int amount) {
        vector<int> mn(amount + 1, INF);
        mn[0] = 0;
        for (int a = 1; a <= amount; a++)
            for (int c : coins)
                if (c <= a && mn[a - c] != INF) mn[a] = min(mn[a], mn[a - c] + 1);
        return mn;
    }

public:
    int coinChange(vector<int>& coins, int amount) {
        vector<int> mn = minTable(validate(coins, amount), amount);
        return mn[amount] == INF ? -1 : mn[amount];
    }

    optional<vector<int>> coinChangePlan(vector<int>& coins, int amount) {
        vector<int> uniq = validate(coins, amount);
        vector<int> mn = minTable(uniq, amount);
        if (mn[amount] == INF) return nullopt;
        vector<int> plan;
        for (int a = amount; a > 0;)
            for (int c : uniq)
                if (c <= a && mn[a - c] == mn[a] - 1) {
                    plan.push_back(c);
                    a -= c;
                    break;
                }
        sort(plan.rbegin(), plan.rend());
        return plan;
    }

    int countCombinations(vector<int>& coins, int amount) {
        vector<int> uniq = validate(coins, amount);
        vector<long long> ways(amount + 1, 0);
        ways[0] = 1;
        for (int c : uniq)
            for (int a = c; a <= amount; a++) ways[a] += ways[a - c];
        return ways[amount];
    }
};
