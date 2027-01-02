// L1: one pass: copy intervals ending before the new one, absorb the overlapping ones, copy the rest: O(n).
// L2: sort the new intervals, then merge two sorted lists while coalescing: O(n + m log m).
// L3: RangeModule as a TreeMap from start to end of disjoint half-open ranges: O(log n) amortised per call.
import java.util.*;

class Solution {
    private static void checkClosed(int[] iv) {
        if (iv[0] > iv[1]) throw new IllegalArgumentException("invalid interval [" + iv[0] + ", " + iv[1] + "]");
    }

    public int[][] insert(int[][] intervals, int[] newInterval) {
        checkClosed(newInterval);
        List<int[]> out = new ArrayList<>();
        int s = newInterval[0], e = newInterval[1];
        int i = 0, n = intervals.length;
        while (i < n && intervals[i][1] < s) {
            out.add(new int[] {intervals[i][0], intervals[i][1]});
            i++;
        }
        while (i < n && intervals[i][0] <= e) {
            s = Math.min(s, intervals[i][0]);
            e = Math.max(e, intervals[i][1]);
            i++;
        }
        out.add(new int[] {s, e});
        while (i < n) {
            out.add(new int[] {intervals[i][0], intervals[i][1]});
            i++;
        }
        return out.toArray(new int[0][]);
    }

    public int[][] insertMany(int[][] intervals, int[][] newIntervals) {
        for (int[] iv : newIntervals) checkClosed(iv);
        int[][] extra = newIntervals.clone();
        Arrays.sort(extra, (x, y) -> Integer.compare(x[0], y[0]));
        List<int[]> out = new ArrayList<>();
        int i = 0, j = 0;
        while (i < intervals.length || j < extra.length) {
            int[] next;
            if (j >= extra.length || (i < intervals.length && intervals[i][0] <= extra[j][0])) next = intervals[i++];
            else next = extra[j++];
            int[] last = out.isEmpty() ? null : out.get(out.size() - 1);
            if (last != null && next[0] <= last[1]) last[1] = Math.max(last[1], next[1]);
            else out.add(new int[] {next[0], next[1]});
        }
        return out.toArray(new int[0][]);
    }
}

class RangeModule {
    private final TreeMap<Integer, Integer> map = new TreeMap<>(); // start -> end, disjoint, non-touching

    public RangeModule() {
    }

    private static void check(int left, int right) {
        if (!(left < right)) throw new IllegalArgumentException("need left < right, got [" + left + ", " + right + ")");
    }

    public void addRange(int left, int right) {
        check(left, right);
        Map.Entry<Integer, Integer> prev = map.floorEntry(left);
        if (prev != null && prev.getValue() >= left) {
            left = prev.getKey();
            right = Math.max(right, prev.getValue());
        }
        Map.Entry<Integer, Integer> next = map.ceilingEntry(left);
        while (next != null && next.getKey() <= right) {
            right = Math.max(right, next.getValue());
            map.remove(next.getKey());
            next = map.ceilingEntry(left);
        }
        map.put(left, right);
    }

    public void removeRange(int left, int right) {
        check(left, right);
        Map.Entry<Integer, Integer> prev = map.lowerEntry(left);
        if (prev != null && prev.getValue() > left) {
            int end = prev.getValue();
            map.put(prev.getKey(), left);          // piece sticking out on the left
            if (end > right) map.put(right, end);  // piece sticking out on the right
        }
        Map.Entry<Integer, Integer> next = map.ceilingEntry(left);
        while (next != null && next.getKey() < right) {
            map.remove(next.getKey());
            if (next.getValue() > right) map.put(right, next.getValue());
            next = map.ceilingEntry(left);
        }
    }

    public boolean queryRange(int left, int right) {
        check(left, right);
        Map.Entry<Integer, Integer> e = map.floorEntry(left);
        return e != null && right <= e.getValue();
    }

    public int[][] ranges() {
        int[][] out = new int[map.size()][];
        int i = 0;
        for (Map.Entry<Integer, Integer> e : map.entrySet()) out[i++] = new int[] {e.getKey(), e.getValue()};
        return out;
    }
}
