// L1/L2 carFleet: sort by position (closest to target first) and compare arrival times; a car that
//   arrives strictly later than the fleet ahead starts a new fleet. O(n log n).
// L3 collisionTimes: monotonic stack scanning from the front car backwards; drop cars we can't catch
//   or that merge before we reach them. O(n).
import java.util.*;

class Solution {
    public int carFleet(int target, int[] position, int[] speed) {
        if (position.length != speed.length) throw new IllegalArgumentException("position and speed lengths differ");
        int n = position.length;
        Set<Integer> seen = new HashSet<>();
        for (int i = 0; i < n; i++) {
            int p = position[i];
            if (p < 0 || p >= target) throw new IllegalArgumentException("position " + p + " out of range");
            if (speed[i] <= 0) throw new IllegalArgumentException("speed must be positive");
            if (!seen.add(p)) throw new IllegalArgumentException("duplicate position " + p);
        }
        Integer[] order = new Integer[n];
        for (int i = 0; i < n; i++) order[i] = i;
        Arrays.sort(order, (a, b) -> Integer.compare(position[b], position[a]));
        int fleets = 0;
        double slowestAhead = 0; // arrival time of the fleet directly ahead
        for (int i : order) {
            double time = (double) (target - position[i]) / speed[i];
            if (time > slowestAhead) {
                fleets++;
                slowestAhead = time;
            }
        }
        return fleets;
    }

    public double[] collisionTimes(int[][] cars) {
        int n = cars.length;
        double[] answer = new double[n];
        Arrays.fill(answer, -1);
        int[] stack = new int[n]; // candidate cars ahead, nearest on top
        int top = 0;
        for (int i = n - 1; i >= 0; i--) {
            int p = cars[i][0], v = cars[i][1];
            while (top > 0) {
                int j = stack[top - 1];
                int pj = cars[j][0], vj = cars[j][1];
                if (v <= vj) { top--; continue; } // never catches j
                double t = (double) (pj - p) / (v - vj);
                if (answer[j] > 0 && t > answer[j]) { top--; continue; } // j merged ahead first
                answer[i] = t;
                break;
            }
            stack[top++] = i;
        }
        return answer;
    }
}
