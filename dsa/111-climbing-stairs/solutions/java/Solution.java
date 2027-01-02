// L1: Fibonacci with two rolling variables: O(n) time, O(1) space.
// L2: the 2x2 Fibonacci matrix raised to the n-th power by repeated squaring, mod m: O(log n).
// L3: ways[i] = sum of ways[i - s] over the allowed step sizes: O(n * k); listing every climb is
//     backtracking over the sorted distinct step sizes, O(output size).
import java.util.*;

class Solution {
    private static void assertCount(long n) {
        if (n < 0) throw new IllegalArgumentException("n must be a non-negative integer");
    }

    public long climbStairs(int n) {
        assertCount(n);
        long prev = 1, curr = 1; // ways(i - 1), ways(i)
        for (int i = 2; i <= n; i++) {
            long next = prev + curr;
            prev = curr;
            curr = next;
        }
        return curr;
    }

    public int climbStairsMod(long n, int mod) {
        assertCount(n);
        if (mod < 1) throw new IllegalArgumentException("mod must be a positive integer");
        long m = mod;
        long[] result = {1, 0, 0, 1};
        long[] base = {1, 1, 1, 0};
        for (long e = n; e > 0; e >>= 1) {
            if ((e & 1) == 1) result = mul(result, base, m);
            base = mul(base, base, m);
        }
        return (int) (result[0] % m);
    }

    /** 2x2 matrix product mod m; entries stay below 2^31, so products fit in a long. */
    private static long[] mul(long[] a, long[] b, long m) {
        return new long[] {
            (a[0] * b[0] + a[1] * b[2]) % m,
            (a[0] * b[1] + a[1] * b[3]) % m,
            (a[2] * b[0] + a[3] * b[2]) % m,
            (a[2] * b[1] + a[3] * b[3]) % m,
        };
    }

    private static int[] cleanSteps(int[] steps) {
        for (int s : steps) {
            if (s < 1) throw new IllegalArgumentException("steps must be positive integers");
        }
        return Arrays.stream(steps).distinct().sorted().toArray();
    }

    public int climbStairsWithSteps(int n, int[] steps) {
        assertCount(n);
        int[] sizes = cleanSteps(steps);
        long[] ways = new long[n + 1];
        ways[0] = 1;
        for (int i = 1; i <= n; i++) {
            for (int s : sizes) {
                if (s > i) break;
                ways[i] += ways[i - s];
            }
        }
        return (int) ways[n];
    }

    public int[][] listClimbs(int n, int[] steps) {
        assertCount(n);
        int[] sizes = cleanSteps(steps);
        List<int[]> out = new ArrayList<>();
        climb(n, sizes, new ArrayList<>(), out);
        return out.toArray(new int[0][]);
    }

    private static void climb(int left, int[] sizes, List<Integer> path, List<int[]> out) {
        if (left == 0) {
            out.add(path.stream().mapToInt(Integer::intValue).toArray());
            return;
        }
        for (int s : sizes) {
            if (s > left) break;
            path.add(s);
            climb(left - s, sizes, path, out);
            path.remove(path.size() - 1);
        }
    }
}
