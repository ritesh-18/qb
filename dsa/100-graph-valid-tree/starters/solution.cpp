// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.

class Solution {
public:
    // L1, L2.
    bool validTree(int n, vector<vector<int>>& edges) {
        throw logic_error("TODO");
    }

    // L3.
    vector<int> findRedundantConnection(vector<vector<int>>& edges) {
        throw logic_error("TODO");
    }
};

// L2.
class UnionFind {
public:
    UnionFind(int n) {
    }

    // The representative (root) of x's set.
    int find(int x) {
        throw logic_error("TODO");
    }

    // Merge the sets of a and b. Returns false if they were already in the same set.
    bool union_(int a, int b) {
        throw logic_error("TODO");
    }

    bool connected(int a, int b) {
        throw logic_error("TODO");
    }

    // Number of separate sets.
    int components() { // a getter in TypeScript
        throw logic_error("TODO");
    }

    // Number of elements in x's set.
    int componentSize(int x) {
        throw logic_error("TODO");
    }
};
