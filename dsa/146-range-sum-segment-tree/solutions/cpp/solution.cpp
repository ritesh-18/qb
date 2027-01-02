// 146 · Range Sum Query (Segment Tree)
// L1/L2 NumArray: iterative bottom-up segment tree (leaves at tree[n..2n-1]).
//    update and sumRange O(log n), build O(n).
// L3 RangeAddSum: segment tree with lazy propagation for range add + range sum, O(log n) each.

static void checkRange(int n, int left, int right) {
    if (left < 0 || right >= n || left > right) throw invalid_argument("invalid range");
}

class NumArray {
    int n;
    vector<long long> tree;

public:
    NumArray(vector<int>& nums) : n(nums.size()), tree(2 * nums.size(), 0) {
        for (int i = 0; i < n; i++) tree[n + i] = nums[i];
        for (int i = n - 1; i >= 1; i--) tree[i] = tree[2 * i] + tree[2 * i + 1];
    }

    int length() { return n; }

    void update(int index, int val) {
        checkRange(n, index, index);
        int i = index + n;
        tree[i] = val;
        for (i >>= 1; i >= 1; i >>= 1) tree[i] = tree[2 * i] + tree[2 * i + 1];
    }

    long long sumRange(int left, int right) {
        checkRange(n, left, right);
        long long sum = 0;
        for (int l = left + n, r = right + n + 1; l < r; l >>= 1, r >>= 1) {
            if (l & 1) sum += tree[l++];
            if (r & 1) sum += tree[--r];
        }
        return sum;
    }
};

class RangeAddSum {
    int n;
    vector<long long> sum, lazy;  // lazy[node] = pending add for every element under node

    void build(const vector<int>& nums, int node, int lo, int hi) {
        if (lo == hi) {
            sum[node] = nums[lo];
            return;
        }
        int mid = (lo + hi) / 2;
        build(nums, 2 * node, lo, mid);
        build(nums, 2 * node + 1, mid + 1, hi);
        sum[node] = sum[2 * node] + sum[2 * node + 1];
    }

    void apply(int node, int lo, int hi, long long delta) {
        sum[node] += delta * (hi - lo + 1);
        lazy[node] += delta;
    }

    void push(int node, int lo, int hi) {
        if (lazy[node] == 0) return;
        int mid = (lo + hi) / 2;
        apply(2 * node, lo, mid, lazy[node]);
        apply(2 * node + 1, mid + 1, hi, lazy[node]);
        lazy[node] = 0;
    }

    void add(int node, int lo, int hi, int l, int r, long long delta) {
        if (r < lo || hi < l) return;
        if (l <= lo && hi <= r) {
            apply(node, lo, hi, delta);  // fully covered: remember the add here
            return;
        }
        push(node, lo, hi);
        int mid = (lo + hi) / 2;
        add(2 * node, lo, mid, l, r, delta);
        add(2 * node + 1, mid + 1, hi, l, r, delta);
        sum[node] = sum[2 * node] + sum[2 * node + 1];
    }

    long long query(int node, int lo, int hi, int l, int r) {
        if (r < lo || hi < l) return 0;
        if (l <= lo && hi <= r) return sum[node];
        push(node, lo, hi);
        int mid = (lo + hi) / 2;
        return query(2 * node, lo, mid, l, r) + query(2 * node + 1, mid + 1, hi, l, r);
    }

public:
    RangeAddSum(vector<int>& nums) : n(nums.size()), sum(4 * max<size_t>(1, nums.size()), 0), lazy(sum.size(), 0) {
        if (n > 0) build(nums, 1, 0, n - 1);
    }

    void addRange(int left, int right, int delta) {
        checkRange(n, left, right);
        add(1, 0, n - 1, left, right, delta);
    }

    int sumRange(int left, int right) {
        checkRange(n, left, right);
        return query(1, 0, n - 1, left, right);
    }

    int get(int index) { return sumRange(index, index); }
};
