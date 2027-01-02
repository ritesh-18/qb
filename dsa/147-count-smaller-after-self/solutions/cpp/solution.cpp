// 147 · Count of Smaller Numbers After Self
// Coordinate-compress the values, then scan from the right with a Fenwick tree counting
// the values seen so far. O(n log n).
// L3 reversePairs (i < j, nums[i] > 2 · nums[j]): scan left to right, counting earlier
//    values greater than 2v with the same Fenwick tree. O(n log n).

class Solution {
    struct Fenwick {
        vector<int> tree;
        explicit Fenwick(int n) : tree(n + 1, 0) {}
        void add(int i, int delta) {
            for (; i < (int)tree.size(); i += i & -i) tree[i] += delta;
        }
        int prefix(int i) const {  // sum of positions 1..i
            int s = 0;
            for (; i > 0; i -= i & -i) s += tree[i];
            return s;
        }
    };

    template <class T>
    static vector<T> sortedUnique(const vector<T>& v) {
        vector<T> out = v;
        sort(out.begin(), out.end());
        out.erase(unique(out.begin(), out.end()), out.end());
        return out;
    }

public:
    vector<int> countSmaller(vector<long long>& nums) {
        vector<long long> values = sortedUnique(nums);
        Fenwick bit(values.size());
        vector<int> out(nums.size(), 0);
        for (int i = (int)nums.size() - 1; i >= 0; i--) {
            int rank = lower_bound(values.begin(), values.end(), nums[i]) - values.begin() + 1;
            out[i] = bit.prefix(rank - 1);  // strictly smaller
            bit.add(rank, 1);
        }
        return out;
    }

    long long reversePairs(vector<int>& nums) {
        vector<int> values = sortedUnique(nums);
        Fenwick bit(values.size());
        long long count = 0;
        int seen = 0;
        for (int v : nums) {
            // Earlier elements <= 2v: their count is the rank of the largest value <= 2v.
            long long twice = 2LL * v;
            int atMost = upper_bound(values.begin(), values.end(), twice,
                                     [](long long x, int y) { return x < y; }) - values.begin();
            count += seen - bit.prefix(atMost);
            bit.add(lower_bound(values.begin(), values.end(), v) - values.begin() + 1, 1);
            seen++;
        }
        return count;
    }
};
