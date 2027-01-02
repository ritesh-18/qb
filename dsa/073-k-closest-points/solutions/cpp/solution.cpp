// K Closest Points to Origin.
// Entries are ranked by (squared distance, arrival order). A max-heap keeps the k best seen so far; its
// top is the worst kept entry, replaced when something better arrives.
// L1/L2 kClosest: O(n log k) time, O(k) space.
// L3 KClosestTracker: the same bounded heap over a stream; add O(log k), closest O(k log k).

namespace {

struct Entry {
    vector<int> point;
    long long dist;   // squared distance
    long long order;  // index or arrival number, for ties
    bool operator<(const Entry& o) const { return dist != o.dist ? dist < o.dist : order < o.order; }
};

void checkK(long long k, long long max) {
    if (k < 0 || k > max) throw RangeError("k must be an integer from 0 to " + to_string(max));
}

// Keeps the k smallest entries; the heap top is the worst of them.
struct BestK {
    size_t k;
    priority_queue<Entry> heap;

    void offer(Entry e) {
        if (k == 0) return;
        if (heap.size() < k) heap.push(move(e));
        else if (e < heap.top()) {
            heap.pop();
            heap.push(move(e));
        }
    }

    vector<vector<int>> sortedPoints() const {
        vector<Entry> all;
        for (auto copy = heap; !copy.empty(); copy.pop()) all.push_back(copy.top());
        reverse(all.begin(), all.end());  // the heap pops worst first
        vector<vector<int>> out;
        for (auto& e : all) out.push_back(e.point);
        return out;
    }
};

long long sq(long long x) { return x * x; }

}  // namespace

class Solution {
public:
    vector<vector<int>> kClosest(vector<vector<int>>& points, int k) {
        checkK(k, points.size());
        BestK best{(size_t)k, {}};
        for (size_t i = 0; i < points.size(); i++)
            best.offer({points[i], sq(points[i][0]) + sq(points[i][1]), (long long)i});
        return best.sortedPoints();
    }
};

class KClosestTracker {
    BestK best;
    vector<int> origin;
    long long arrivals = 0;

public:
    KClosestTracker(int k, vector<int>& origin) : best{(size_t)max(k, 0), {}}, origin(origin) {
        checkK(k, LLONG_MAX);
        if (this->origin.empty()) this->origin = {0, 0};
    }

    void add(vector<int>& p) {
        best.offer({p, sq((long long)p[0] - origin[0]) + sq((long long)p[1] - origin[1]), arrivals++});
    }

    vector<vector<int>> closest() { return best.sortedPoints(); }
};
