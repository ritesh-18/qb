// 099 · Course Schedule II
// L1/L2 findOrder: Kahn's algorithm; the order courses leave the queue is valid. O(V + E).
// L3 scheduleBySemester: Kahn's one whole level at a time; each level is a semester. O(V log V + E).

class Solution {
    static void buildGraph(int numCourses, const vector<vector<int>>& prerequisites,
                           vector<vector<int>>& next, vector<int>& indegree) {
        if (numCourses < 0) throw invalid_argument("bad numCourses");
        next.assign(numCourses, {});
        indegree.assign(numCourses, 0);
        for (auto& p : prerequisites) {
            int a = p[0], b = p[1];
            if (a < 0 || a >= numCourses || b < 0 || b >= numCourses)
                throw invalid_argument("course is out of range");
            next[b].push_back(a);  // b must come before a
            indegree[a]++;
        }
    }

public:
    vector<int> findOrder(int numCourses, vector<vector<int>>& prerequisites) {
        vector<vector<int>> next;
        vector<int> indegree, order;
        buildGraph(numCourses, prerequisites, next, indegree);
        order.reserve(numCourses);
        for (int i = 0; i < numCourses; i++)
            if (indegree[i] == 0) order.push_back(i);
        for (size_t head = 0; head < order.size(); head++)
            for (int after : next[order[head]])
                if (--indegree[after] == 0) order.push_back(after);
        if ((int)order.size() != numCourses) return {};
        return order;
    }

    vector<vector<int>> scheduleBySemester(int numCourses, vector<vector<int>>& prerequisites) {
        vector<vector<int>> next;
        vector<int> indegree, current;
        buildGraph(numCourses, prerequisites, next, indegree);
        for (int i = 0; i < numCourses; i++)
            if (indegree[i] == 0) current.push_back(i);
        vector<vector<int>> semesters;
        int taken = 0;
        while (!current.empty()) {
            sort(current.begin(), current.end());
            taken += current.size();
            vector<int> upcoming;
            for (int course : current)
                for (int after : next[course])
                    if (--indegree[after] == 0) upcoming.push_back(after);
            semesters.push_back(move(current));
            current = move(upcoming);
        }
        if (taken != numCourses) return {};
        return semesters;
    }
};
