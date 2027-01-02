// 076 · Find Median from Data Stream
// L1/L2: two heaps (max-heap of the lower half, min-heap of the upper half).
//        addNum O(log n), findMedian O(1).
// L3: sliding-window median with two multisets (lower / upper halves) kept balanced.
//     O(n log k) time, O(k) space.

class Solution {
public:
    vector<double> medianSlidingWindow(vector<int>& nums, int k) {
        int n = nums.size();
        if (k < 1 || k > n) throw invalid_argument("k must be an integer from 1 to n");
        multiset<int> low, high;  // every element of low <= every element of high
        // Keep low.size() == high.size() or low.size() == high.size() + 1.
        auto balance = [&] {
            if (low.size() > high.size() + 1) {
                high.insert(*prev(low.end()));
                low.erase(prev(low.end()));
            } else if (high.size() > low.size()) {
                low.insert(*high.begin());
                high.erase(high.begin());
            }
        };
        auto add = [&](int x) {
            if (low.empty() || x <= *prev(low.end())) low.insert(x);
            else high.insert(x);
            balance();
        };
        auto remove = [&](int x) {
            auto it = low.find(x);
            if (it != low.end()) low.erase(it);
            else high.erase(high.find(x));
            balance();
        };
        auto median = [&]() -> double {
            if (k % 2 == 1) return *prev(low.end());
            return ((double)*prev(low.end()) + (double)*high.begin()) / 2;
        };

        vector<double> out;
        out.reserve(n - k + 1);
        for (int i = 0; i < k; i++) add(nums[i]);
        out.push_back(median());
        for (int i = k; i < n; i++) {
            add(nums[i]);
            remove(nums[i - k]);
            out.push_back(median());
        }
        return out;
    }
};

class MedianFinder {
    priority_queue<int> low;                              // smaller half, max on top
    priority_queue<int, vector<int>, greater<int>> high;  // larger half, min on top
    // Invariant: low.size() == high.size() or low.size() == high.size() + 1.

public:
    MedianFinder() {}

    int size() { return low.size() + high.size(); }

    void addNum(int num) {
        if (low.empty() || num <= low.top()) low.push(num);
        else high.push(num);
        if (low.size() > high.size() + 1) {
            high.push(low.top());
            low.pop();
        } else if (high.size() > low.size()) {
            low.push(high.top());
            high.pop();
        }
    }

    double findMedian() {
        if (low.empty()) throw invalid_argument("no numbers added yet");
        if (low.size() > high.size()) return low.top();
        return ((double)low.top() + (double)high.top()) / 2;
    }
};
