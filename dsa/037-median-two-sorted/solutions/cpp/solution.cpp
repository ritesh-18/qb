// Median of Two Sorted Arrays (binary search on the partition of the shorter array).
// L1/L2 findMedianSortedArrays: choose i from a and half - i from b so that every left value <= every
//    right value. O(log(min(m, n))) time, O(1) space.
// L3 kthOfTwoSorted: the same partition search with a left side of exactly k values. O(log(min(m, n))).

class Solution {
    static constexpr long long NEG = LLONG_MIN, POS = LLONG_MAX;

public:
    double findMedianSortedArrays(vector<int>& a, vector<int>& b) {
        if (a.size() > b.size()) return findMedianSortedArrays(b, a);  // search the shorter array
        int m = a.size(), n = b.size();
        if (m + n == 0) throw RangeError("both arrays are empty");

        int half = (m + n + 1) / 2;  // left half gets the extra one if odd
        int lo = 0, hi = m;
        while (lo <= hi) {
            int i = lo + (hi - lo) / 2, j = half - i;
            long long aLeft = i > 0 ? a[i - 1] : NEG, aRight = i < m ? a[i] : POS;
            long long bLeft = j > 0 ? b[j - 1] : NEG, bRight = j < n ? b[j] : POS;
            if (aLeft <= bRight && bLeft <= aRight) {
                long long leftMax = max(aLeft, bLeft);
                if ((m + n) % 2 == 1) return (double)leftMax;
                return (leftMax + min(aRight, bRight)) / 2.0;
            }
            if (aLeft > bRight) hi = i - 1;  // took too many from a
            else lo = i + 1;                 // took too few from a
        }
        throw logic_error("unreachable: inputs must be sorted");
    }

    int kthOfTwoSorted(vector<int>& a, vector<int>& b, int k) {
        if (a.size() > b.size()) return kthOfTwoSorted(b, a, k);
        int m = a.size(), n = b.size();
        if (k < 1 || k > m + n) throw RangeError("k must be in 1.." + to_string(m + n));

        int lo = max(0, k - n), hi = min(k, m);
        while (lo <= hi) {
            int i = lo + (hi - lo) / 2, j = k - i;
            long long aLeft = i > 0 ? a[i - 1] : NEG, aRight = i < m ? a[i] : POS;
            long long bLeft = j > 0 ? b[j - 1] : NEG, bRight = j < n ? b[j] : POS;
            if (aLeft <= bRight && bLeft <= aRight) return (int)max(aLeft, bLeft);
            if (aLeft > bRight) hi = i - 1;
            else lo = i + 1;
        }
        throw logic_error("unreachable: inputs must be sorted");
    }
};
