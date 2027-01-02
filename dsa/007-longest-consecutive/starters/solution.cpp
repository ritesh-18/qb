// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.

class Solution {
public:
    // L1, L2. L1 (L2: O(n), even with many duplicates).
    int longestConsecutive(vector<int>& nums) {
        throw logic_error("TODO");
    }

    // L3. L3: the longest run's values ascending; ties -> smallest start.
    vector<int> longestConsecutiveRun(vector<int>& nums) {
        throw logic_error("TODO");
    }
};

// L3. L3: numbers arrive one at a time.
class ConsecutiveTracker {
public:
    ConsecutiveTracker() {
    }

    void add(int x) {
        throw logic_error("TODO");
    }

    int longest() {
        throw logic_error("TODO");
    }
};
