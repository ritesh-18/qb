// Min Stack and Min Queue.
// L1/L2 MinStack: a second stack where mins[i] = min(values[0..i]). Every operation O(1).
// L3 MinQueue: two min-stacks; enqueue onto `back`, refill `front` from `back` when it runs dry.
//    Amortised O(1) per operation; getMin is the smaller of the two stacks' mins.

class MinStack {
    vector<long long> values;
    vector<long long> mins;  // mins[i] = minimum of values[0..i]

public:
    MinStack() {}

    void push(long long x) {
        mins.push_back(mins.empty() ? x : min(x, mins.back()));
        values.push_back(x);
    }

    long long pop() {
        if (values.empty()) throw RangeError("pop from empty stack");
        long long x = values.back();
        values.pop_back();
        mins.pop_back();
        return x;
    }

    int top() {
        if (values.empty()) throw RangeError("top of empty stack");
        return (int)values.back();
    }

    long long getMin() {
        if (mins.empty()) throw RangeError("getMin of empty stack");
        return mins.back();
    }

    int size() { return (int)values.size(); }
};

class MinQueue {
    MinStack back, frontStack;

    void refill() {
        if (frontStack.size() == 0)
            while (back.size() > 0) frontStack.push(back.pop());
    }

public:
    MinQueue() {}

    void enqueue(int x) { back.push(x); }

    int dequeue() {
        if (size() == 0) throw RangeError("dequeue from empty queue");
        refill();
        return (int)frontStack.pop();
    }

    int front() {
        if (size() == 0) throw RangeError("front of empty queue");
        refill();
        return frontStack.top();
    }

    int getMin() {
        if (size() == 0) throw RangeError("getMin of empty queue");
        if (back.size() == 0) return (int)frontStack.getMin();
        if (frontStack.size() == 0) return (int)back.getMin();
        return (int)min(back.getMin(), frontStack.getMin());
    }

    int size() { return back.size() + frontStack.size(); }
};
