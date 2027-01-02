// 134 · Gas Station
// L1/L2 canCompleteCircuit: one pass; whenever the tank goes negative, no station up to
//    here can be the start, so restart after it. O(n) time, O(1) space.
// L3 allValidStarts: prefix sums P; start s works when every P[j] - P[s] >= 0 before the
//    wrap and total + P[j] - P[s] >= 0 after it, checked with suffix / prefix minima. O(n).

class Solution {
    static void validate(const vector<int>& gas, const vector<int>& cost) {
        if (gas.empty() || gas.size() != cost.size())
            throw invalid_argument("gas and cost must be non-empty and the same length");
    }

public:
    int canCompleteCircuit(vector<int>& gas, vector<int>& cost) {
        validate(gas, cost);
        long long total = 0, tank = 0;
        int start = 0;
        for (int i = 0; i < (int)gas.size(); i++) {
            long long diff = (long long)gas[i] - cost[i];
            total += diff;
            tank += diff;
            if (tank < 0) {
                start = i + 1;
                tank = 0;
            }
        }
        return total >= 0 ? start : -1;
    }

    vector<int> allValidStarts(vector<int>& gas, vector<int>& cost) {
        validate(gas, cost);
        int n = gas.size();
        vector<long long> P(n + 1, 0);
        for (int i = 0; i < n; i++) P[i + 1] = P[i] + gas[i] - cost[i];
        long long total = P[n];
        if (total < 0) return {};
        vector<long long> sufMin(n + 2, LLONG_MAX);
        for (int j = n; j >= 0; j--) sufMin[j] = min(P[j], sufMin[j + 1]);
        vector<int> result;
        long long preMin = LLONG_MAX;  // min(P[1..s])
        for (int s = 0; s < n; s++) {
            if (s >= 1) preMin = min(preMin, P[s]);
            bool beforeWrap = sufMin[s + 1] - P[s] >= 0;
            bool afterWrap = preMin == LLONG_MAX || total + preMin - P[s] >= 0;
            if (beforeWrap && afterWrap) result.push_back(s);
        }
        return result;
    }
};
