import java.util.*;

class Solution {
    public int[] twoSum(int[] nums, int target) {
        HashMap<Integer, Integer> seen = new HashMap<>();
        for (int i = 0; i < nums.length; i++) {
            Integer j = seen.get(target - nums[i]);
            if (j != null) return new int[] { j, i };
            seen.putIfAbsent(nums[i], i);
        }
        return null;
    }
    public int[] twoSumSorted(int[] a, int target) {
        int i = 0, j = a.length - 1;
        while (i < j) {
            long s = (long) a[i] + a[j];
            if (s == target) return new int[] { i, j };
            if (s < target) i++; else j--;
        }
        return null;
    }
    public int[][] twoSumAllPairs(int[] nums, int target) {
        TreeMap<Integer, Integer> c = new TreeMap<>();
        for (int x : nums) c.merge(x, 1, Integer::sum);
        List<int[]> out = new ArrayList<>();
        for (int a : c.keySet()) {
            int b = target - a;
            if (a < b && c.containsKey(b)) out.add(new int[] { a, b });
            else if (a == b && c.get(a) >= 2) out.add(new int[] { a, b });
        }
        return out.toArray(new int[0][]);
    }
}

class TwoSumStream {
    private final HashMap<Integer, Integer> c = new HashMap<>();
    public TwoSumStream() {}
    public void add(int n) { c.merge(n, 1, Integer::sum); }
    public boolean find(int target) {
        for (Map.Entry<Integer, Integer> e : c.entrySet()) {
            long b = (long) target - e.getKey();
            if (b == e.getKey()) { if (e.getValue() >= 2) return true; }
            else if (b >= Integer.MIN_VALUE && b <= Integer.MAX_VALUE && c.containsKey((int) b)) return true;
        }
        return false;
    }
}
