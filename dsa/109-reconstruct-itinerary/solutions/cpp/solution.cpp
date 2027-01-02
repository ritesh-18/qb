// 109 · Reconstruct Itinerary
// Hierholzer's algorithm, iterative: always fly the smallest unused ticket; an airport with
// no tickets left is final for its branch and goes onto the (reversed) route.
// O(E log E) time.
// L3 findEulerPath: pick the start from the degree balance (out - in = +1, else the
//    smallest departure airport), and reject graphs with no Euler path.

class Solution {
    // Destinations per airport, sorted descending so pop_back() gives the smallest.
    static unordered_map<string, vector<string>> buildGraph(const vector<vector<string>>& tickets) {
        unordered_map<string, vector<string>> graph;
        for (auto& t : tickets) graph[t[0]].push_back(t[1]);
        for (auto& [_, list] : graph) sort(list.rbegin(), list.rend());
        return graph;
    }

    static vector<string> hierholzer(unordered_map<string, vector<string>> graph, const string& start) {
        vector<string> stack = {start}, route;
        while (!stack.empty()) {
            auto it = graph.find(stack.back());
            if (it != graph.end() && !it->second.empty()) {
                string next = move(it->second.back());
                it->second.pop_back();
                stack.push_back(move(next));
            } else {
                route.push_back(move(stack.back()));
                stack.pop_back();
            }
        }
        reverse(route.begin(), route.end());
        return route;
    }

public:
    vector<string> findItinerary(vector<vector<string>>& tickets) {
        vector<string> route = hierholzer(buildGraph(tickets), "JFK");
        if (route.size() != tickets.size() + 1) throw runtime_error("no itinerary from JFK uses every ticket");
        return route;
    }

    optional<vector<string>> findEulerPath(vector<vector<string>>& tickets) {
        if (tickets.empty()) return vector<string>{};
        unordered_map<string, int> balance;  // out-degree minus in-degree
        for (auto& t : tickets) {
            balance[t[0]]++;
            balance[t[1]]--;
        }
        optional<string> start;
        int plus = 0, minus = 0;
        for (auto& [airport, b] : balance) {
            if (b == 1) {
                plus++;
                start = airport;
            } else if (b == -1) {
                minus++;
            } else if (b != 0) {
                return nullopt;
            }
        }
        if (plus > 1 || minus > 1 || plus != minus) return nullopt;
        if (!start)
            for (auto& t : tickets)
                if (!start || t[0] < *start) start = t[0];
        vector<string> route = hierholzer(buildGraph(tickets), *start);
        if (route.size() != tickets.size() + 1) return nullopt;  // disconnected
        return route;
    }
};
