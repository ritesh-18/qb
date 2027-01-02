// 098 · Course Schedule
// L1/L2 canFinish: Kahn's algorithm; all courses peel off exactly when there is no cycle.
//    O(V + E).
// L3 findCycle: every course Kahn could not remove has an unremoved prerequisite, so
//    walking backwards through those must repeat a course; the repeated stretch is a cycle.

class Solution {
    struct Graph {
        vector<vector<int>> next, prev;  // next[b] = courses needing b; prev[a] = prerequisites of a
        vector<int> indegree;
    };

    static Graph buildGraph(int numCourses, const vector<vector<int>>& prerequisites) {
        if (numCourses < 0) throw invalid_argument("bad numCourses");
        Graph g{vector<vector<int>>(numCourses), vector<vector<int>>(numCourses), vector<int>(numCourses, 0)};
        for (auto& p : prerequisites) {
            int a = p[0], b = p[1];
            if (a < 0 || a >= numCourses || b < 0 || b >= numCourses)
                throw invalid_argument("course is out of range");
            g.next[b].push_back(a);
            g.prev[a].push_back(b);
            g.indegree[a]++;
        }
        return g;
    }

    // Kahn's algorithm: removed[i] = 1 for every course that can be taken; returns how many.
    static int peel(int numCourses, const Graph& g, vector<char>& removed) {
        vector<int> indegree = g.indegree, queue;
        removed.assign(numCourses, 0);
        for (int i = 0; i < numCourses; i++)
            if (indegree[i] == 0) queue.push_back(i);
        for (size_t head = 0; head < queue.size(); head++) {
            int course = queue[head];
            removed[course] = 1;
            for (int after : g.next[course])
                if (--indegree[after] == 0) queue.push_back(after);
        }
        return queue.size();
    }

public:
    bool canFinish(int numCourses, vector<vector<int>>& prerequisites) {
        Graph g = buildGraph(numCourses, prerequisites);
        vector<char> removed;
        return peel(numCourses, g, removed) == numCourses;
    }

    optional<vector<int>> findCycle(int numCourses, vector<vector<int>>& prerequisites) {
        Graph g = buildGraph(numCourses, prerequisites);
        vector<char> removed;
        if (peel(numCourses, g, removed) == numCourses) return nullopt;
        int x = 0;
        while (removed[x]) x++;
        vector<int> posInWalk(numCourses, -1), walk;
        while (posInWalk[x] == -1) {
            posInWalk[x] = walk.size();
            walk.push_back(x);
            for (int p : g.prev[x])
                if (!removed[p]) {
                    x = p;
                    break;
                }
        }
        // walk[i + 1] is a prerequisite of walk[i]; reverse for "each one before the next".
        vector<int> cycle(walk.begin() + posInWalk[x], walk.end());
        reverse(cycle.begin(), cycle.end());
        return cycle;
    }
};
