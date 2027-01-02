// L1, L2: greedy BFS by layers: every index up to layerEnd takes `jumps` jumps; the furthest reach
//         from that layer ends the next one. O(n) time, O(1) space; -1 when a layer is empty.
// L3: the same layers, remembering the index with the furthest reach in each layer as the jump point.
import java.util.*;

class Solution {
    public int minJumps(int[] nums) {
        if (nums.length == 0) throw new IllegalArgumentException("nums must not be empty");
        int last = nums.length - 1, jumps = 0;
        long layerEnd = 0, furthest = 0; // reachable with `jumps` / `jumps + 1` jumps
        for (int i = 0; i < last; i++) {
            furthest = Math.max(furthest, (long) i + nums[i]);
            if (i == layerEnd) {
                if (furthest <= i) return -1; // the next layer is empty: stuck
                jumps++;
                layerEnd = furthest;
                if (layerEnd >= last) return jumps;
            }
        }
        return jumps; // only reached when last == 0
    }

    public int[] jumpPath(int[] nums) {
        if (nums.length == 0) throw new IllegalArgumentException("nums must not be empty");
        int last = nums.length - 1;
        if (last == 0) return new int[] {0};
        List<Integer> jumpFrom = new ArrayList<>();
        long layerEnd = 0, furthest = 0;
        int bestIndex = 0;
        for (int i = 0; i < last; i++) {
            if ((long) i + nums[i] > furthest) {
                furthest = (long) i + nums[i];
                bestIndex = i;
            }
            if (i == layerEnd) {
                if (furthest <= i) return null;
                jumpFrom.add(bestIndex);
                layerEnd = furthest;
                if (layerEnd >= last) break;
            }
        }
        jumpFrom.add(last);
        return jumpFrom.stream().mapToInt(Integer::intValue).toArray();
    }
}
