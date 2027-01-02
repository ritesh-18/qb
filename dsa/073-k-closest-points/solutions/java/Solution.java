// L1/L2 kClosest: a size-k max-heap keyed by (squared distance, input order); the top is the worst
//   kept point and is replaced by anything better. O(n log k), then sort the k results.
// L3 KClosestTracker: the same bounded heap over a stream, ties broken by arrival order. add O(log k).
import java.util.*;

/** A size-bounded heap that keeps the k best points (closest first, earlier first on ties). */
final class BestK {
    private final int k;
    // entries: {squared distance, order, x, y}; the head is the worst kept entry
    private final PriorityQueue<long[]> heap = new PriorityQueue<>(BestK::worstFirst);

    BestK(int k) {
        this.k = k;
    }

    /** Positive if a ranks after b: farther away, or equally far and later. */
    private static int rankAfter(long[] a, long[] b) {
        return a[0] != b[0] ? Long.compare(a[0], b[0]) : Long.compare(a[1], b[1]);
    }

    private static int worstFirst(long[] a, long[] b) {
        return rankAfter(b, a);
    }

    void offer(long dist, long order, int x, int y) {
        if (k == 0) return;
        long[] e = { dist, order, x, y };
        if (heap.size() < k) heap.add(e);
        else if (rankAfter(heap.peek(), e) > 0) {
            heap.poll();
            heap.add(e);
        }
    }

    int[][] sorted() {
        List<long[]> all = new ArrayList<>(heap);
        all.sort(BestK::rankAfter);
        int[][] out = new int[all.size()][];
        for (int i = 0; i < out.length; i++) out[i] = new int[] { (int) all.get(i)[2], (int) all.get(i)[3] };
        return out;
    }
}

class Solution {
    public int[][] kClosest(int[][] points, int k) {
        if (k < 0 || k > points.length) throw new IllegalArgumentException("k must be an integer from 0 to " + points.length);
        BestK best = new BestK(k);
        for (int i = 0; i < points.length; i++) {
            long x = points[i][0], y = points[i][1];
            best.offer(x * x + y * y, i, points[i][0], points[i][1]);
        }
        return best.sorted();
    }
}

class KClosestTracker {
    private final BestK best;
    private final int ox, oy;
    private long arrivals = 0;

    public KClosestTracker(int k, int[] origin) {
        if (k < 0) throw new IllegalArgumentException("k must be a non-negative integer");
        this.best = new BestK(k);
        this.ox = origin[0];
        this.oy = origin[1];
    }

    public void add(int[] p) {
        long dx = (long) p[0] - ox, dy = (long) p[1] - oy;
        best.offer(dx * dx + dy * dy, arrivals++, p[0], p[1]);
    }

    public int[][] closest() {
        return best.sorted();
    }
}
