// 124 · Coin Change II
// L1/L2 change / changeMod: unbounded-knapsack counting with the coin loop outside, so
//    each combination is counted once. O(amount · coins).
// L3 changeBounded: at most counts[i] of coin i, via a sliding-window prefix sum per coin.
//    O(amount · coins). countOrdered: amount loop outside, so order matters.

class Solution {
    static constexpr int MOD = 1'000'000'007;

    static vector<int> validate(int amount, const vector<int>& coins) {
        if (amount < 0) throw invalid_argument("amount must be a non-negative integer");
        for (int c : coins)
            if (c <= 0) throw invalid_argument("coins must be positive integers");
        vector<int> types = coins;  // the same coin listed twice is still one coin type
        sort(types.begin(), types.end());
        types.erase(unique(types.begin(), types.end()), types.end());
        return types;
    }

public:
    int change(int amount, vector<int>& coins) {
        vector<int> types = validate(amount, coins);
        vector<long long> ways(amount + 1, 0);
        ways[0] = 1;
        for (int coin : types)
            for (int x = coin; x <= amount; x++) ways[x] += ways[x - coin];
        return ways[amount];
    }

    int changeMod(int amount, vector<int>& coins) {
        vector<int> types = validate(amount, coins);
        vector<int> ways(amount + 1, 0);
        ways[0] = 1;
        for (int coin : types)
            for (int x = coin; x <= amount; x++) ways[x] = (ways[x] + ways[x - coin]) % MOD;
        return ways[amount];
    }

    int changeBounded(int amount, vector<int>& coins, vector<int>& counts) {
        if (coins.size() != counts.size()) throw invalid_argument("coins and counts must have the same length");
        if (validate(amount, coins).size() != coins.size()) throw invalid_argument("coins must be distinct");
        for (int k : counts)
            if (k < 0) throw invalid_argument("counts must be non-negative integers");
        vector<long long> prev(amount + 1, 0), next(amount + 1, 0);
        prev[0] = 1;
        for (size_t i = 0; i < coins.size(); i++) {
            long long coin = coins[i], span = (counts[i] + 1LL) * coin;  // limit + 1 coins is too many
            for (int x = 0; x <= amount; x++) {
                long long v = prev[x];
                if (x >= coin) v += next[x - coin];
                if (x >= span) v -= prev[x - span];
                v %= MOD;
                if (v < 0) v += MOD;
                next[x] = v;
            }
            swap(prev, next);
        }
        return prev[amount];
    }

    int countOrdered(int amount, vector<int>& coins) {
        vector<int> types = validate(amount, coins);
        vector<int> ways(amount + 1, 0);
        ways[0] = 1;
        for (int x = 1; x <= amount; x++) {
            long long v = 0;
            for (int coin : types)
                if (coin <= x) v += ways[x - coin];
            ways[x] = v % MOD;
        }
        return ways[amount];
    }
};
