// L1, L2: Kahn's algorithm: the BFS order of courses whose prerequisites are all taken is a valid
//         order; [] if a cycle leaves courses behind. O(V + E), iterative.
// L3: Kahn's algorithm level by level: each semester takes every course that became available,
//     sorted. O(V log V + E).
import java.util.*;

class Solution {
    private static int[] buildGraph(int numCourses, int[][] prerequisites, List<List<Integer>> next) {
        if (numCourses < 0) throw new IllegalArgumentException("bad numCourses: " + numCourses);
        for (int i = 0; i < numCourses; i++) next.add(new ArrayList<>());
        int[] indegree = new int[numCourses];
        for (int[] p : prerequisites) {
            for (int x : p) {
                if (x < 0 || x >= numCourses) throw new IllegalArgumentException("course " + x + " is out of range");
            }
            next.get(p[1]).add(p[0]); // p[1] must come before p[0]
            indegree[p[0]]++;
        }
        return indegree;
    }

    public int[] findOrder(int numCourses, int[][] prerequisites) {
        List<List<Integer>> next = new ArrayList<>();
        int[] indegree = buildGraph(numCourses, prerequisites, next);
        int[] order = new int[numCourses];
        int tail = 0;
        for (int i = 0; i < numCourses; i++) if (indegree[i] == 0) order[tail++] = i;
        for (int head = 0; head < tail; head++) {
            for (int after : next.get(order[head])) {
                if (--indegree[after] == 0) order[tail++] = after;
            }
        }
        return tail == numCourses ? order : new int[0];
    }

    public int[][] scheduleBySemester(int numCourses, int[][] prerequisites) {
        List<List<Integer>> next = new ArrayList<>();
        int[] indegree = buildGraph(numCourses, prerequisites, next);
        List<Integer> current = new ArrayList<>();
        for (int i = 0; i < numCourses; i++) if (indegree[i] == 0) current.add(i);
        List<int[]> semesters = new ArrayList<>();
        int taken = 0;
        while (!current.isEmpty()) {
            int[] semester = current.stream().mapToInt(Integer::intValue).sorted().toArray();
            semesters.add(semester);
            taken += semester.length;
            List<Integer> upcoming = new ArrayList<>();
            for (int course : semester) {
                for (int after : next.get(course)) {
                    if (--indegree[after] == 0) upcoming.add(after);
                }
            }
            current = upcoming;
        }
        return taken == numCourses ? semesters.toArray(new int[0][]) : new int[0][];
    }
}
