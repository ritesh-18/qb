// Kth Largest Element in a Stream.
// L1/L2 KthLargest: a min-heap holding the k largest values so far; its top is the k-th largest.
//    add is O(log k); smaller values are dropped for good.
// L3 KthLargestWithRemove: removals can bring a dropped value back, so keep every value in two ordered
//    multisets: `top` (the k largest) and `rest`. add/remove rebalance one element: O(log n);
//    kth is O(1).

namespace {

void checkK(int k) {
    if (k < 1) throw RangeError("k must be a positive integer");
}

}  // namespace

class KthLargest {
    int k;
    priority_queue<long long, vector<long long>, greater<long long>> heap;

public:
    KthLargest(int k, vector<long long>& nums) : k(k) {
        checkK(k);
        for (long long n : nums) add(n);
    }

    optional<long long> add(long long val) {
        if ((int)heap.size() < k) heap.push(val);
        else if (val > heap.top()) {
            heap.pop();
            heap.push(val);
        }
        if ((int)heap.size() == k) return heap.top();
        return nullopt;
    }
};

class KthLargestWithRemove {
    int k;
    multiset<int> top;   // the k largest values (fewer if there aren't k yet)
    multiset<int> rest;  // everything else, all <= *top.begin()

public:
    KthLargestWithRemove(int k, vector<int>& nums) : k(k) {
        checkK(k);
        for (int n : nums) add(n);
    }

    int size() { return int(top.size() + rest.size()); }

    void add(int val) {
        top.insert(val);
        if ((int)top.size() > k) {
            rest.insert(*top.begin());
            top.erase(top.begin());
        }
    }

    bool remove(int val) {
        auto it = rest.find(val);
        if (it != rest.end()) {
            rest.erase(it);
            return true;
        }
        it = top.find(val);
        if (it == top.end()) return false;
        top.erase(it);
        if (!rest.empty()) {  // refill top with the largest remaining value
            auto largest = prev(rest.end());
            top.insert(*largest);
            rest.erase(largest);
        }
        return true;
    }

    optional<int> kth() {
        if ((int)top.size() < k) return nullopt;
        return *top.begin();
    }
};
