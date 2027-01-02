// L1/L2 dailyTemperatures: monotonic stack of days still waiting for a warmer day
//   (temperatures decreasing bottom to top), O(n) time.
// L3 StockSpanner: monotonic stack of (price, span); smaller-or-equal prices are absorbed,
//   amortised O(1) per call.
import java.util.*;

class Solution {
    public int[] dailyTemperatures(long[] temps) {
        int n = temps.length;
        int[] answer = new int[n];
        int[] waiting = new int[n]; // stack of indices
        int top = 0;
        for (int i = 0; i < n; i++) {
            while (top > 0 && temps[waiting[top - 1]] < temps[i]) {
                int j = waiting[--top];
                answer[j] = i - j;
            }
            waiting[top++] = i;
        }
        return answer;
    }
}

class StockSpanner {
    private final ArrayDeque<int[]> stack = new ArrayDeque<>(); // {price, span}, prices strictly decreasing

    public StockSpanner() {
    }

    public int next(int price) {
        int span = 1;
        // An earlier price <= today can never stop a future span, so absorb it.
        while (!stack.isEmpty() && stack.peek()[0] <= price) span += stack.pop()[1];
        stack.push(new int[] { price, span });
        return span;
    }
}
