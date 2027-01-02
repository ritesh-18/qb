// L1, L2: Kahn's algorithm (repeatedly take courses with no remaining prerequisites); all courses
//         are taken iff there is no cycle. O(V + E) time and space, iterative.
// L3: after peeling, every remaining course lies on or leads to a cycle; walk prerequisite edges
//     among the remaining courses until a course repeats, and return that loop in course order.
import java.util.*;

class Solution {
    /** Fills next[b] (courses that need b) and prev[a] (prerequisites of a); returns indegrees. */
    private static int[] buildGraph(int numCourses, int[][] prerequisites, List<List<Integer>> next, List<List<Integer>> prev) {
        if (numCourses < 0) throw new IllegalArgumentException("bad numCourses: " + numCourses);
        for (int i = 0; i < numCourses; i++) {
            next.add(new ArrayList<>());
            prev.add(new ArrayList<>());
        }
        int[] indegree = new int[numCourses];
        for (int[] p : prerequisites) {
            for (int x : p) {
                if (x < 0 || x >= numCourses) throw new IllegalArgumentException("course " + x + " is out of range");
            }
            next.get(p[1]).add(p[0]);
            prev.get(p[0]).add(p[1]);
            indegree[p[0]]++;
        }
        return indegree;
    }

    /** Kahn's algorithm: marks removed[i] for every course that can be taken; returns how many. */
    private static int peel(int numCourses, List<List<Integer>> next, int[] indegree, boolean[] removed) {
        int[] queue = new int[numCourses];
        int tail = 0;
        for (int i = 0; i < numCourses; i++) if (indegree[i] == 0) queue[tail++] = i;
        for (int head = 0; head < tail; head++) {
            int course = queue[head];
            removed[course] = true;
            for (int after : next.get(course)) {
                if (--indegree[after] == 0) queue[tail++] = after;
            }
        }
        return tail;
    }

    public boolean canFinish(int numCourses, int[][] prerequisites) {
        List<List<Integer>> next = new ArrayList<>(), prev = new ArrayList<>();
        int[] indegree = buildGraph(numCourses, prerequisites, next, prev);
        return peel(numCourses, next, indegree, new boolean[numCourses]) == numCourses;
    }

    public int[] findCycle(int numCourses, int[][] prerequisites) {
        List<List<Integer>> next = new ArrayList<>(), prev = new ArrayList<>();
        int[] indegree = buildGraph(numCourses, prerequisites, next, prev);
        boolean[] removed = new boolean[numCourses];
        if (peel(numCourses, next, indegree, removed) == numCourses) return null;
        int start = 0;
        while (removed[start]) start++;
        int[] posInWalk = new int[numCourses];
        Arrays.fill(posInWalk, -1);
        List<Integer> walk = new ArrayList<>();
        int x = start;
        while (posInWalk[x] == -1) {
            posInWalk[x] = walk.size();
            walk.add(x);
            for (int p : prev.get(x)) { // every remaining course has a remaining prerequisite
                if (!removed[p]) {
                    x = p;
                    break;
                }
            }
        }
        List<Integer> cycle = walk.subList(posInWalk[x], walk.size());
        int[] out = new int[cycle.size()];
        for (int i = 0; i < out.length; i++) out[i] = cycle.get(out.length - 1 - i); // prerequisite first
        return out;
    }
}
