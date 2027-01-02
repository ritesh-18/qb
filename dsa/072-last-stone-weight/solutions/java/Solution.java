// L1/L2 lastStoneWeight: max-heap; repeatedly smash the two heaviest. O(n log n).
// L3 lastStoneWeightII: every final weight is |sum(A) - sum(B)| for some split of the stones, so find
//   the reachable subset sum closest to total / 2 with a 0/1 knapsack bitset. O(n * total).
import java.util.*;

class Solution {
    private static void checkStones(int[] stones) {
        for (int s : stones) if (s < 1) throw new IllegalArgumentException("invalid stone weight: " + s);
    }

    public int lastStoneWeight(int[] stones) {
        checkStones(stones);
        PriorityQueue<Integer> heap = new PriorityQueue<>(Collections.reverseOrder());
        for (int s : stones) heap.add(s);
        while (heap.size() > 1) {
            int y = heap.poll(), x = heap.poll();
            if (y != x) heap.add(y - x);
        }
        return heap.isEmpty() ? 0 : heap.poll();
    }

    public int lastStoneWeightII(int[] stones) {
        checkStones(stones);
        int total = 0;
        for (int s : stones) total += s;
        int half = total / 2;
        BitSet reachable = new BitSet(half + 1);
        reachable.set(0);
        for (int s : stones)
            for (int sum = half; sum >= s; sum--) // downwards, so each stone is used at most once
                if (reachable.get(sum - s)) reachable.set(sum);
        return total - 2 * reachable.previousSetBit(half);
    }
}
