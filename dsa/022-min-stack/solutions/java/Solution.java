// L1/L2 MinStack: a second stack where mins[i] = min(values[0..i]); every operation O(1).
// L3 MinQueue: two min-stacks (back for enqueue, front refilled from back when empty);
//   amortised O(1) per operation, getMin = min of both stacks' minimums.
import java.util.*;

class MinStack {
    private long[] values = new long[16];
    private long[] mins = new long[16];
    private int n = 0;

    public MinStack() {
    }

    public void push(long x) {
        if (n == values.length) {
            values = Arrays.copyOf(values, n * 2);
            mins = Arrays.copyOf(mins, n * 2);
        }
        mins[n] = n == 0 ? x : Math.min(x, mins[n - 1]);
        values[n++] = x;
    }

    public long pop() {
        if (n == 0) throw new IllegalArgumentException("pop from empty stack");
        return values[--n];
    }

    public int top() {
        if (n == 0) throw new IllegalArgumentException("top of empty stack");
        return (int) values[n - 1];
    }

    public long getMin() {
        if (n == 0) throw new IllegalArgumentException("getMin of empty stack");
        return mins[n - 1];
    }

    public int size() {
        return n;
    }
}

class MinQueue {
    private final MinStack back = new MinStack();
    private final MinStack frontStack = new MinStack();

    public MinQueue() {
    }

    public void enqueue(int x) {
        back.push(x);
    }

    private void refill() {
        if (frontStack.size() == 0)
            while (back.size() > 0) frontStack.push(back.pop());
    }

    public int dequeue() {
        if (size() == 0) throw new IllegalArgumentException("dequeue from empty queue");
        refill();
        return (int) frontStack.pop();
    }

    public int front() {
        if (size() == 0) throw new IllegalArgumentException("front of empty queue");
        refill();
        return frontStack.top();
    }

    public int getMin() {
        if (size() == 0) throw new IllegalArgumentException("getMin of empty queue");
        if (back.size() == 0) return (int) frontStack.getMin();
        if (frontStack.size() == 0) return (int) back.getMin();
        return (int) Math.min(back.getMin(), frontStack.getMin());
    }

    public int size() {
        return back.size() + frontStack.size();
    }
}
