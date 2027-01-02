// L1, L2: canAttendMeetings sorts by start and checks neighbours: O(n log n).
//         minMeetingRooms sorts starts and ends separately and sweeps: O(n log n) time, O(n) space.
// L3: assignRooms processes meetings by start with a min-heap of busy rooms (by end) and a
//     min-heap of free room numbers, always reusing the lowest free room: O(n log n).
import java.util.*;

class Solution {
    private static void check(int[][] intervals) {
        for (int[] iv : intervals) {
            if (!(iv[0] < iv[1])) {
                throw new IllegalArgumentException("invalid meeting [" + iv[0] + ", " + iv[1] + "]: need start < end");
            }
        }
    }

    public boolean canAttendMeetings(int[][] intervals) {
        check(intervals);
        int[][] sorted = intervals.clone();
        Arrays.sort(sorted, (a, b) -> Integer.compare(a[0], b[0]));
        for (int i = 1; i < sorted.length; i++) {
            if (sorted[i][0] < sorted[i - 1][1]) return false;
        }
        return true;
    }

    public int minMeetingRooms(int[][] intervals) {
        check(intervals);
        int n = intervals.length;
        int[] starts = new int[n], ends = new int[n];
        for (int i = 0; i < n; i++) {
            starts[i] = intervals[i][0];
            ends[i] = intervals[i][1];
        }
        Arrays.sort(starts);
        Arrays.sort(ends);
        int inUse = 0, maxInUse = 0, j = 0;
        for (int s : starts) {
            while (ends[j] <= s) { // a meeting ending exactly at s frees its room
                j++;
                inUse--;
            }
            inUse++;
            maxInUse = Math.max(maxInUse, inUse);
        }
        return maxInUse;
    }

    public int[] assignRooms(int[][] intervals) {
        check(intervals);
        int n = intervals.length;
        Integer[] order = new Integer[n];
        for (int i = 0; i < n; i++) order[i] = i;
        Arrays.sort(order, (a, b) -> intervals[a][0] != intervals[b][0]
                ? Integer.compare(intervals[a][0], intervals[b][0]) : Integer.compare(a, b));
        PriorityQueue<int[]> busy = new PriorityQueue<>((x, y) -> Integer.compare(x[0], y[0])); // {end, room}
        PriorityQueue<Integer> free = new PriorityQueue<>();
        int[] room = new int[n];
        int opened = 0;
        for (int i : order) {
            int s = intervals[i][0];
            while (!busy.isEmpty() && busy.peek()[0] <= s) free.add(busy.poll()[1]);
            int r = free.isEmpty() ? opened++ : free.poll();
            room[i] = r;
            busy.add(new int[] {intervals[i][1], r});
        }
        return room;
    }
}
