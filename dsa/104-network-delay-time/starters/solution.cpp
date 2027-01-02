// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct ShortestPathResult { int time; vector<int> path; };

class Solution {
public:
    // L1, L2. L1 + L2: time for a signal from k to reach every node, or -1.
    double networkDelayTime(vector<vector<double>>& times, int n, int k) {
        throw logic_error("TODO");
    }

    // L3.
    optional<ShortestPathResult> shortestPath(vector<vector<double>>& times, int n, int k, int target) {
        throw logic_error("TODO");
    }
};
