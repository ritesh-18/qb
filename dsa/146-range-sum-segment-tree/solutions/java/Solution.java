// L1, L2: iterative bottom-up segment tree (leaves at tree[n..2n-1]): point update and range sum
//         in O(log n), build in O(n).
// L3: segment tree with lazy propagation: a range add stops at fully covered nodes and records a
//     pending delta, pushed down only when a query or update needs the children. O(log n) each.
import java.util.*;

final class Ranges {
    static void check(int n, int left, int right) {
        if (left < 0 || right >= n || left > right) {
            throw new IllegalArgumentException("invalid range [" + left + ", " + right + "] for length " + n);
        }
    }
}

class NumArray {
    private final int n;
    private final long[] tree;

    public NumArray(int[] nums) {
        n = nums.length;
        tree = new long[2 * n];
        for (int i = 0; i < n; i++) tree[n + i] = nums[i];
        for (int i = n - 1; i >= 1; i--) tree[i] = tree[2 * i] + tree[2 * i + 1];
    }

    public int length() {
        return n;
    }

    public void update(int index, int val) {
        Ranges.check(n, index, index);
        int i = index + n;
        tree[i] = val;
        for (i >>= 1; i >= 1; i >>= 1) tree[i] = tree[2 * i] + tree[2 * i + 1];
    }

    public long sumRange(int left, int right) {
        Ranges.check(n, left, right);
        long sum = 0;
        for (int l = left + n, r = right + n + 1; l < r; l >>= 1, r >>= 1) {
            if ((l & 1) == 1) sum += tree[l++];
            if ((r & 1) == 1) sum += tree[--r];
        }
        return sum;
    }
}

class RangeAddSum {
    private final int n;
    private final long[] sum;
    private final long[] lazy; // pending add for every element under this node

    public RangeAddSum(int[] nums) {
        n = nums.length;
        sum = new long[4 * Math.max(1, n)];
        lazy = new long[4 * Math.max(1, n)];
        if (n > 0) build(nums, 1, 0, n - 1);
    }

    public void addRange(int left, int right, int delta) {
        Ranges.check(n, left, right);
        add(1, 0, n - 1, left, right, delta);
    }

    public int sumRange(int left, int right) {
        Ranges.check(n, left, right);
        return (int) query(1, 0, n - 1, left, right);
    }

    public int get(int index) {
        return sumRange(index, index);
    }

    private void build(int[] nums, int node, int lo, int hi) {
        if (lo == hi) {
            sum[node] = nums[lo];
            return;
        }
        int mid = (lo + hi) >>> 1;
        build(nums, 2 * node, lo, mid);
        build(nums, 2 * node + 1, mid + 1, hi);
        sum[node] = sum[2 * node] + sum[2 * node + 1];
    }

    private void apply(int node, int lo, int hi, long delta) {
        sum[node] += delta * (hi - lo + 1);
        lazy[node] += delta;
    }

    private void push(int node, int lo, int hi) {
        if (lazy[node] != 0) {
            int mid = (lo + hi) >>> 1;
            apply(2 * node, lo, mid, lazy[node]);
            apply(2 * node + 1, mid + 1, hi, lazy[node]);
            lazy[node] = 0;
        }
    }

    private void add(int node, int lo, int hi, int l, int r, long delta) {
        if (r < lo || hi < l) return;
        if (l <= lo && hi <= r) {
            apply(node, lo, hi, delta); // fully covered: stop here, remember the add
            return;
        }
        push(node, lo, hi);
        int mid = (lo + hi) >>> 1;
        add(2 * node, lo, mid, l, r, delta);
        add(2 * node + 1, mid + 1, hi, l, r, delta);
        sum[node] = sum[2 * node] + sum[2 * node + 1];
    }

    private long query(int node, int lo, int hi, int l, int r) {
        if (r < lo || hi < l) return 0;
        if (l <= lo && hi <= r) return sum[node];
        push(node, lo, hi);
        int mid = (lo + hi) >>> 1;
        return query(2 * node, lo, mid, l, r) + query(2 * node + 1, mid + 1, hi, l, r);
    }
}
