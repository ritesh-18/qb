// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Provided for you (already defined; do not redefine):
//   struct Version { int timestamp; string value; };


// L1, L2, L3.
class TimeMap {
public:
    TimeMap() {
    }

    // L1. L3: timestamps may arrive out of order; the same key and timestamp overwrites.
    void set(string& key, string& value, int timestamp) {
        throw logic_error("TODO");
    }

    // L1 (L2: O(log n)). Value with the largest timestamp <= t, or ''.
    string get(string& key, int timestamp) {
        throw logic_error("TODO");
    }

    // L3. Versions with from <= timestamp <= to, ascending. RangeError if from > to.
    vector<Version> history(string& key, int from, int to) {
        throw logic_error("TODO");
    }
};
