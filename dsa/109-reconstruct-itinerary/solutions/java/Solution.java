// L1, L2: iterative Hierholzer's algorithm, always flying the smallest unused ticket (a min-heap per
//         airport); airports are emitted when stuck, so the route comes out reversed. O(E log E).
// L3: an Euler path exists iff at most one airport has out - in = 1 (the start), at most one has
//     in - out = 1, all others are balanced, and every ticket is reachable. Start from the +1
//     airport, or the smallest departure when all are balanced. O(E log E).
import java.util.*;

class Solution {
    private static Map<String, PriorityQueue<String>> buildGraph(String[][] tickets) {
        Map<String, PriorityQueue<String>> graph = new HashMap<>();
        for (String[] t : tickets) graph.computeIfAbsent(t[0], k -> new PriorityQueue<>()).add(t[1]);
        return graph;
    }

    private static List<String> hierholzer(Map<String, PriorityQueue<String>> graph, String start) {
        Deque<String> stack = new ArrayDeque<>();
        stack.push(start);
        List<String> route = new ArrayList<>();
        while (!stack.isEmpty()) {
            PriorityQueue<String> next = graph.get(stack.peek());
            if (next != null && !next.isEmpty()) stack.push(next.poll());
            else route.add(stack.pop()); // no tickets left here: final for this branch
        }
        Collections.reverse(route);
        return route;
    }

    public String[] findItinerary(String[][] tickets) {
        List<String> route = hierholzer(buildGraph(tickets), "JFK");
        if (route.size() != tickets.length + 1) throw new IllegalStateException("no itinerary from JFK uses every ticket");
        return route.toArray(new String[0]);
    }

    public String[] findEulerPath(String[][] tickets) {
        if (tickets.length == 0) return new String[0];
        Map<String, Integer> balance = new HashMap<>(); // out-degree minus in-degree
        for (String[] t : tickets) {
            balance.merge(t[0], 1, Integer::sum);
            balance.merge(t[1], -1, Integer::sum);
        }
        String start = null;
        int plus = 0, minus = 0;
        for (Map.Entry<String, Integer> e : balance.entrySet()) {
            int b = e.getValue();
            if (b == 1) {
                plus++;
                start = e.getKey();
            } else if (b == -1) {
                minus++;
            } else if (b != 0) {
                return null;
            }
        }
        if (plus > 1 || minus > 1 || plus != minus) return null;
        if (start == null) {
            for (String[] t : tickets) if (start == null || t[0].compareTo(start) < 0) start = t[0];
        }
        List<String> route = hierholzer(buildGraph(tickets), start);
        return route.size() == tickets.length + 1 ? route.toArray(new String[0]) : null; // shorter: disconnected
    }
}
