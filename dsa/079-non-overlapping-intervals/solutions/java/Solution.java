// L1, L2: greedy by earliest end: keep every interval that starts at or after the last kept end;
//         the answer is n minus the kept count. O(n log n) time, O(n) space.
// L3: the same greedy returns the kept indices (sorted); arrows sort by end and shoot at each end
//     not already covered (closed intervals, so touching balloons share an arrow). O(n log n).
import java.util.*;

class Solution {
    private static void checkHalfOpen(int[][] intervals) {
        for (int[] iv : intervals) {
            if (!(iv[0] < iv[1])) {
                throw new IllegalArgumentException("invalid interval [" + iv[0] + ", " + iv[1] + "]: need start < end");
            }
        }
    }

    private static int[] sortedByEnd(int[][] intervals) {
        Integer[] order = new Integer[intervals.length];
        for (int i = 0; i < order.length; i++) order[i] = i;
        Arrays.sort(order, (a, b) -> Integer.compare(intervals[a][1], intervals[b][1]));
        int[] out = new int[order.length];
        for (int i = 0; i < out.length; i++) out[i] = order[i];
        return out;
    }

    private static int[] greedyKeep(int[][] intervals) {
        int[] kept = new int[intervals.length];
        int count = 0;
        long lastEnd = Long.MIN_VALUE;
        for (int i : sortedByEnd(intervals)) {
            if (intervals[i][0] >= lastEnd) {
                kept[count++] = i;
                lastEnd = intervals[i][1];
            }
        }
        return Arrays.copyOf(kept, count);
    }

    public int eraseOverlapIntervals(int[][] intervals) {
        checkHalfOpen(intervals);
        return intervals.length - greedyKeep(intervals).length;
    }

    public int[] maxNonOverlappingSet(int[][] intervals) {
        checkHalfOpen(intervals);
        int[] kept = greedyKeep(intervals);
        Arrays.sort(kept);
        return kept;
    }

    public int findMinArrowShots(int[][] points) {
        for (int[] p : points) {
            if (p[0] > p[1]) throw new IllegalArgumentException("invalid balloon [" + p[0] + ", " + p[1] + "]");
        }
        int arrows = 0;
        long arrowAt = Long.MIN_VALUE;
        for (int i : sortedByEnd(points)) {
            if (points[i][0] > arrowAt) {
                arrows++;
                arrowAt = points[i][1];
            }
        }
        return arrows;
    }
}
