// L1/L2 KthLargest: a min-heap holding the k largest values so far; its top is the k-th largest.
//   add is O(log k); smaller values are dropped for good.
// L3 KthLargestWithRemove: removals can bring a dropped value back, so keep everything in two sorted
//   multisets: `top` (the k largest) and `rest`, rebalancing after each change. add/remove O(log n),
//   kth O(1).
import java.util.*;

class KthLargest {
    private final int k;
    private final PriorityQueue<Long> heap = new PriorityQueue<>();

    public KthLargest(int k, long[] nums) {
        if (k < 1) throw new IllegalArgumentException("k must be a positive integer");
        this.k = k;
        for (long n : nums) add(n);
    }

    public Long add(long val) {
        if (heap.size() < k) heap.add(val);
        else if (val > heap.peek()) {
            heap.poll();
            heap.add(val);
        } // otherwise val can never matter again: drop it
        return heap.size() == k ? heap.peek() : null;
    }
}

class KthLargestWithRemove {
    private final int k;
    private final TreeMap<Integer, Integer> top = new TreeMap<>();  // value -> count, the k largest
    private final TreeMap<Integer, Integer> rest = new TreeMap<>(); // everything else
    private int topSize = 0, restSize = 0;

    public KthLargestWithRemove(int k, int[] nums) {
        if (k < 1) throw new IllegalArgumentException("k must be a positive integer");
        this.k = k;
        for (int n : nums) add(n);
    }

    public int size() {
        return topSize + restSize;
    }

    public void add(int val) {
        if (topSize < k || val > top.firstKey()) {
            inc(top, val);
            topSize++;
            if (topSize > k) { // push the smallest of the top down to the rest
                int low = top.firstKey();
                dec(top, low);
                topSize--;
                inc(rest, low);
                restSize++;
            }
        } else {
            inc(rest, val);
            restSize++;
        }
    }

    public boolean remove(int val) {
        if (top.containsKey(val)) {
            dec(top, val);
            topSize--;
            if (restSize > 0) { // refill the top from the largest of the rest
                int high = rest.lastKey();
                dec(rest, high);
                restSize--;
                inc(top, high);
                topSize++;
            }
            return true;
        }
        if (rest.containsKey(val)) {
            dec(rest, val);
            restSize--;
            return true;
        }
        return false;
    }

    public Integer kth() {
        return topSize < k ? null : top.firstKey();
    }

    private static void inc(TreeMap<Integer, Integer> m, int v) {
        m.merge(v, 1, Integer::sum);
    }

    private static void dec(TreeMap<Integer, Integer> m, int v) {
        if (m.merge(v, -1, Integer::sum) == 0) m.remove(v);
    }
}
