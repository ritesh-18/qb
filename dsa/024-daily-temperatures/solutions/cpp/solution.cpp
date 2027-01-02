// Daily Temperatures (monotonic stack).
// L1/L2 dailyTemperatures: a stack of days still waiting for a warmer day (temperatures decreasing
//    bottom to top); each day is pushed and popped once. O(n) time, O(n) space.
// L3 StockSpanner: a stack of (price, span) with strictly decreasing prices; absorb smaller-or-equal
//    prices. Amortised O(1) per call.

class Solution {
public:
    vector<int> dailyTemperatures(vector<long long>& temps) {
        vector<int> answer(temps.size(), 0);
        vector<int> waiting;
        for (int i = 0; i < (int)temps.size(); i++) {
            while (!waiting.empty() && temps[waiting.back()] < temps[i]) {
                answer[waiting.back()] = i - waiting.back();
                waiting.pop_back();
            }
            waiting.push_back(i);
        }
        return answer;
    }
};

class StockSpanner {
    vector<pair<int, int>> stack;  // (price, span)

public:
    StockSpanner() {}

    int next(int price) {
        int span = 1;
        // An earlier price <= today can never stop a future span, so absorb it.
        while (!stack.empty() && stack.back().first <= price) {
            span += stack.back().second;
            stack.pop_back();
        }
        stack.push_back({price, span});
        return span;
    }
};
