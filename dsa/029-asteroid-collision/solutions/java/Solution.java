// L1/L2 asteroidCollision: stack of survivors; a left-mover fights right-movers on top until it
//   explodes or the stack has none. O(n).
// L3 robotCollisions: sort indices by position, keep a stack of live right-movers; each left-mover
//   fights the nearest ones. O(n log n).
import java.util.*;

class Solution {
    public long[] asteroidCollision(long[] asteroids) {
        long[] stack = new long[asteroids.length];
        int top = 0;
        for (long a : asteroids) {
            if (a == 0) throw new IllegalArgumentException("asteroid size must be non-zero");
            boolean alive = true;
            while (alive && a < 0 && top > 0 && stack[top - 1] > 0) {
                if (stack[top - 1] < -a) top--;      // top explodes, keep checking
                else {
                    if (stack[top - 1] == -a) top--; // both explode
                    alive = false;
                }
            }
            if (alive) stack[top++] = a;
        }
        return Arrays.copyOf(stack, top);
    }

    public int[] robotCollisions(int[] positions, int[] healths, String directions) {
        int n = positions.length;
        if (healths.length != n || directions.length() != n) throw new IllegalArgumentException("input lengths differ");
        int[] hp = healths.clone();
        Integer[] order = new Integer[n];
        for (int i = 0; i < n; i++) order[i] = i;
        Arrays.sort(order, (a, b) -> Integer.compare(positions[a], positions[b]));
        int[] rightMovers = new int[n]; // live right-moving robots, nearest on top
        int top = 0;
        for (int i : order) {
            if (directions.charAt(i) == 'R') {
                rightMovers[top++] = i;
                continue;
            }
            while (hp[i] > 0 && top > 0) {
                int j = rightMovers[top - 1];
                if (hp[j] < hp[i]) {
                    top--;
                    hp[j] = 0;
                    hp[i]--;
                } else if (hp[j] > hp[i]) {
                    hp[i] = 0;
                    hp[j]--;
                } else {
                    top--;
                    hp[i] = 0;
                    hp[j] = 0;
                }
            }
        }
        return Arrays.stream(hp).filter(h -> h > 0).toArray();
    }
}
