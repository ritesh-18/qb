// L1, L2: MedianFinder with two heaps (max-heap of the lower half, min-heap of the upper half):
//         addNum O(log n), findMedian O(1).
// L3: sliding-window median with two heaps of indices and lazy deletion: O(n log n) time, O(n) space.
import java.util.*;

class Solution {
    public double[] medianSlidingWindow(int[] nums, int k) {
        int n = nums.length;
        if (k < 1 || k > n) throw new IllegalArgumentException("k must be an integer from 1 to " + n);
        // Order indices by value, ties by index, so every element is distinct.
        Comparator<Integer> less = (i, j) -> nums[i] != nums[j] ? Integer.compare(nums[i], nums[j]) : Integer.compare(i, j);
        TreeSet<Integer> low = new TreeSet<>(less);  // the smaller half (its last is the median when k is odd)
        TreeSet<Integer> high = new TreeSet<>(less); // the larger half
        double[] out = new double[n - k + 1];
        for (int i = 0; i < n; i++) {
            if (low.isEmpty() || less.compare(i, low.last()) < 0) low.add(i);
            else high.add(i);
            if (i >= k) {
                int gone = i - k;
                if (!low.remove(gone)) high.remove(gone);
            }
            while (low.size() > high.size() + 1) high.add(low.pollLast());
            while (high.size() > low.size()) low.add(high.pollFirst());
            if (i >= k - 1) {
                out[i - k + 1] = k % 2 == 1
                        ? nums[low.last()]
                        : ((double) nums[low.last()] + nums[high.first()]) / 2.0;
            }
        }
        return out;
    }
}

class MedianFinder {
    private final PriorityQueue<Integer> low = new PriorityQueue<>(Collections.reverseOrder()); // max-heap
    private final PriorityQueue<Integer> high = new PriorityQueue<>();                          // min-heap

    public MedianFinder() {
    }

    public int size() {
        return low.size() + high.size();
    }

    public void addNum(int num) {
        if (low.isEmpty() || num <= low.peek()) low.add(num);
        else high.add(num);
        if (low.size() > high.size() + 1) high.add(low.poll());
        else if (high.size() > low.size()) low.add(high.poll());
    }

    public double findMedian() {
        if (size() == 0) throw new IllegalArgumentException("no numbers added yet");
        if (low.size() > high.size()) return low.peek();
        return ((double) low.peek() + high.peek()) / 2.0;
    }
}
