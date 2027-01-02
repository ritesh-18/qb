// Kth Largest Element in an Array (quickselect with a random pivot and a 3-way partition).
// L1/L2 findKthLargest: expected O(n) time, O(n) for the working copy (the input is not changed).
// L3 kthLargestDistinct: quickselect over the distinct values. Expected O(n).
// L3 kLargest: quickselect the k-th position, then sort only the first k. O(n + k log k) expected.

namespace {

void checkInt(long long k, long long min, long long max) {
    if (k < min || k > max)
        throw RangeError("k must be an integer from " + to_string(min) + " to " + to_string(max));
}

// Afterwards a[target] holds the value it would have if a were sorted largest first, with everything
// before it >= it and everything after it <= it.
void quickselect(vector<int>& a, int target) {
    static mt19937 rng(12345);
    int lo = 0, hi = (int)a.size() - 1;
    while (lo < hi) {
        int pivot = a[uniform_int_distribution<int>(lo, hi)(rng)];
        // Dutch national flag: a[lo..gt-1] > pivot, a[gt..lt] == pivot, a[lt+1..hi] < pivot.
        int gt = lo, i = lo, lt = hi;
        while (i <= lt) {
            if (a[i] > pivot) swap(a[i++], a[gt++]);
            else if (a[i] < pivot) swap(a[i], a[lt--]);
            else i++;
        }
        if (target < gt) hi = gt - 1;
        else if (target > lt) lo = lt + 1;
        else return;  // inside the block equal to the pivot
    }
}

}  // namespace

class Solution {
public:
    int findKthLargest(vector<int>& nums, int k) {
        checkInt(k, 1, nums.size());
        vector<int> a = nums;
        quickselect(a, k - 1);
        return a[k - 1];
    }

    optional<int> kthLargestDistinct(vector<int>& nums, int k) {
        checkInt(k, 1, LLONG_MAX);
        unordered_set<int> seen(nums.begin(), nums.end());
        vector<int> distinct(seen.begin(), seen.end());
        if ((long long)distinct.size() < k) return nullopt;
        quickselect(distinct, k - 1);
        return distinct[k - 1];
    }

    vector<int> kLargest(vector<int>& nums, int k) {
        checkInt(k, 0, nums.size());
        if (k == 0) return {};
        vector<int> a = nums;
        quickselect(a, k - 1);  // a[0..k-1] are the k largest, in no particular order
        a.resize(k);
        sort(a.begin(), a.end(), greater<int>());
        return a;
    }
};
