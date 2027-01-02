// L1, L2: BFS with an original -> copy map; each copy is registered before its neighbours are wired,
//         so cycles terminate. O(V + E) time and space, iterative (safe on deep graphs).
// L3: the same BFS seeded with several start nodes sharing one map, so shared parts are cloned once.
import java.util.*;

class Solution {
    public GraphNode cloneGraph(GraphNode node) {
        if (node == null) return null;
        return cloneGraphs(new GraphNode[] {node})[0];
    }

    public GraphNode[] cloneGraphs(GraphNode[] nodes) {
        Map<GraphNode, GraphNode> copies = new IdentityHashMap<>();
        List<GraphNode> queue = new ArrayList<>();
        GraphNode[] result = new GraphNode[nodes.length];
        for (int i = 0; i < nodes.length; i++) result[i] = copyOf(nodes[i], copies, queue);
        for (int i = 0; i < queue.size(); i++) {
            GraphNode original = queue.get(i);
            GraphNode copy = copies.get(original);
            List<GraphNode> neighbors = new ArrayList<>(original.neighbors.size());
            for (GraphNode n : original.neighbors) neighbors.add(copyOf(n, copies, queue)); // keeps order
            copy.neighbors = neighbors;
        }
        return result;
    }

    private static GraphNode copyOf(GraphNode original, Map<GraphNode, GraphNode> copies, List<GraphNode> queue) {
        GraphNode copy = copies.get(original);
        if (copy == null) {
            copy = new GraphNode(original.val);
            copies.put(original, copy); // register BEFORE wiring neighbours, so cycles stop here
            queue.add(original);
        }
        return copy;
    }
}
