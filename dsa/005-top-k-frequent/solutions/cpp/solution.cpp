// Top K Frequent Elements.
// All levels: count, then bucket sort by frequency (bucket[f] = items seen f times), walking from the
// highest frequency down and sorting only the buckets actually used. O(n + d) plus sorting those buckets.
// L3 FrequencyTracker: add/remove/count O(1); top(k) O(d) with the same buckets.

namespace {

void checkK(int k) {
    if (k < 1) throw invalid_argument("k must be a positive integer, got " + to_string(k));
}

template <class T, class Map>
vector<T> topKByBuckets(const Map& counts, int k) {
    int maxFreq = 0;
    for (auto& [x, c] : counts) maxFreq = max(maxFreq, c);
    vector<vector<T>> buckets(maxFreq + 1);
    for (auto& [x, c] : counts) buckets[c].push_back(x);

    vector<T> out;
    for (int f = maxFreq; f >= 1 && (int)out.size() < k; f--) {
        auto& b = buckets[f];
        sort(b.begin(), b.end());  // ties: smaller value / alphabetical first
        for (auto& x : b) {
            out.push_back(x);
            if ((int)out.size() == k) break;
        }
    }
    return out;
}

}  // namespace

class Solution {
public:
    vector<int> topKFrequent(vector<int>& nums, int k) {
        checkK(k);
        unordered_map<int, int> counts;
        for (int x : nums) counts[x]++;
        return topKByBuckets<int>(counts, k);
    }

    vector<string> topKFrequentWords(vector<string>& words, int k) {
        checkK(k);
        unordered_map<string, int> counts;
        for (auto& w : words) counts[w]++;
        return topKByBuckets<string>(counts, k);
    }
};

class FrequencyTracker {
    unordered_map<string, int> counts;

public:
    FrequencyTracker() {}

    void add(string& item) { counts[item]++; }

    bool remove(string& item) {
        auto it = counts.find(item);
        if (it == counts.end()) return false;
        if (--it->second == 0) counts.erase(it);
        return true;
    }

    int count(string& item) {
        auto it = counts.find(item);
        return it == counts.end() ? 0 : it->second;
    }

    vector<string> top(int k) {
        checkK(k);
        return topKByBuckets<string>(counts, k);
    }
};
