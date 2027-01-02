// Task Scheduler.
// L1/L2 leastInterval: the most frequent label(s) fix the shape: (maxCount - 1) blocks of n + 1 slots
//    plus one slot per label tied for the max; with enough other tasks there is no idle at all.
//    O(T) time.
// L3 schedule: greedy simulation; each slot runs the available label with the most runs left (ties by
//    label), and labels that just ran wait in a FIFO queue until their cooldown ends.
//    O(slots * log labels).

namespace {

void checkN(int n) {
    if (n < 0) throw RangeError("n must be an integer >= 0");
}

map<string, long long> countLabels(const vector<string>& tasks) {
    map<string, long long> counts;
    for (auto& t : tasks) counts[t]++;
    return counts;
}

}  // namespace

class Solution {
public:
    long long leastInterval(vector<string>& tasks, int n) {
        checkN(n);
        if (tasks.empty()) return 0;
        long long maxCount = 0, numMax = 0;
        for (auto& [label, c] : countLabels(tasks)) {
            if (c > maxCount) {
                maxCount = c;
                numMax = 1;
            } else if (c == maxCount) {
                numMax++;
            }
        }
        return max<long long>(tasks.size(), (maxCount - 1) * (n + 1LL) + numMax);
    }

    vector<optional<string>> schedule(vector<string>& tasks, int n) {
        checkN(n);
        using Item = pair<long long, string>;  // (runs left, label)
        // Most runs left first; ties -> smaller label first.
        auto worse = [](const Item& a, const Item& b) {
            return a.first != b.first ? a.first < b.first : a.second > b.second;
        };
        priority_queue<Item, vector<Item>, decltype(worse)> heap(worse);
        for (auto& [label, c] : countLabels(tasks)) heap.push({c, label});

        vector<optional<string>> out;
        queue<pair<long long, Item>> cooling;  // (ready at, item)
        for (long long time = 0; !heap.empty() || !cooling.empty(); time++) {
            while (!cooling.empty() && cooling.front().first <= time) {
                heap.push(cooling.front().second);
                cooling.pop();
            }
            if (heap.empty()) {
                out.push_back(nullopt);
                continue;
            }
            Item item = heap.top();
            heap.pop();
            out.push_back(item.second);
            if (--item.first > 0) cooling.push({time + n + 1, item});
        }
        return out;
    }
};
