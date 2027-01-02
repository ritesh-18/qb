// 092 · Clone Graph
// BFS with a map original -> copy that doubles as the visited set. A copy is registered
// before its neighbours are wired, so cycles stop there. O(V + E) time and space.
// L3 cloneGraphs clones several entry points into one shared copy.

class Solution {
public:
    GraphNode* cloneGraph(GraphNode* node) {
        if (!node) return nullptr;
        vector<GraphNode*> one = {node};
        return cloneGraphs(one)[0];
    }

    vector<GraphNode*> cloneGraphs(vector<GraphNode*>& nodes) {
        unordered_map<GraphNode*, GraphNode*> copies;
        vector<GraphNode*> queue;
        auto copyOf = [&](GraphNode* original) {
            auto it = copies.find(original);
            if (it != copies.end()) return it->second;
            auto* copy = new GraphNode(original->val);
            copies.emplace(original, copy);
            queue.push_back(original);
            return copy;
        };
        vector<GraphNode*> result;
        for (auto* n : nodes) result.push_back(copyOf(n));
        for (size_t i = 0; i < queue.size(); i++) {
            GraphNode* original = queue[i];
            GraphNode* copy = copies[original];
            copy->neighbors.reserve(original->neighbors.size());
            for (auto* nb : original->neighbors) copy->neighbors.push_back(copyOf(nb));  // keeps order
        }
        return result;
    }
};
