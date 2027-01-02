// L1/L2 leastInterval: the most frequent label(s) decide the shape: (maxCount - 1) blocks of (n + 1)
//   slots plus one slot per label tied for the max; if other tasks fill every gap there is no idle.
//   O(T).
// L3 schedule: greedy simulation: each slot runs the available label with the most runs left (ties by
//   label), and labels that just ran wait in a FIFO queue until their cooldown ends. O(T log L + idle).
import java.util.*;

class Solution {
    private static void checkN(int n) {
        if (n < 0) throw new IllegalArgumentException("n must be an integer >= 0");
    }

    private static Map<String, Integer> countLabels(String[] tasks) {
        Map<String, Integer> counts = new HashMap<>();
        for (String t : tasks) counts.merge(t, 1, Integer::sum);
        return counts;
    }

    public long leastInterval(String[] tasks, int n) {
        checkN(n);
        if (tasks.length == 0) return 0;
        int maxCount = 0, numMax = 0;
        for (int c : countLabels(tasks).values()) {
            if (c > maxCount) {
                maxCount = c;
                numMax = 1;
            } else if (c == maxCount) numMax++;
        }
        return Math.max(tasks.length, (long) (maxCount - 1) * ((long) n + 1) + numMax);
    }

    /** A label and how many runs it has left. */
    private static final class Item {
        final String label;
        int left;

        Item(String label, int left) {
            this.label = label;
            this.left = left;
        }
    }

    public String[] schedule(String[] tasks, int n) {
        checkN(n);
        PriorityQueue<Item> heap = new PriorityQueue<>((a, b) ->
                a.left != b.left ? Integer.compare(b.left, a.left) : a.label.compareTo(b.label));
        countLabels(tasks).forEach((label, left) -> heap.add(new Item(label, left)));
        List<String> out = new ArrayList<>();
        ArrayDeque<Item> cooling = new ArrayDeque<>();
        ArrayDeque<Long> readyAt = new ArrayDeque<>();
        for (long time = 0; !heap.isEmpty() || !cooling.isEmpty(); time++) {
            while (!cooling.isEmpty() && readyAt.peek() <= time) {
                readyAt.poll();
                heap.add(cooling.poll());
            }
            if (heap.isEmpty()) {
                out.add(null); // idle
                continue;
            }
            Item item = heap.poll();
            out.add(item.label);
            if (--item.left > 0) {
                cooling.add(item);
                readyAt.add(time + n + 1);
            }
        }
        return out.toArray(new String[0]);
    }
}
