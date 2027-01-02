// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.

class Solution {
public:
    // L1, L2. L1 (L2: must scale to 200k). Highest count first; ties -> smaller value first.
    vector<int> topKFrequent(vector<int>& nums, int k) {
        throw logic_error("TODO");
    }

    // L3. L3: highest count first; ties -> alphabetical (plain `<`).
    vector<string> topKFrequentWords(vector<string>& words, int k) {
        throw logic_error("TODO");
    }
};

// L3. L3: live counts with top-k queries.
class FrequencyTracker {
public:
    FrequencyTracker() {
    }

    void add(string& item) {
        throw logic_error("TODO");
    }

    bool remove(string& item) {
        throw logic_error("TODO");
    }

    int count(string& item) {
        throw logic_error("TODO");
    }

    vector<string> top(int k) {
        throw logic_error("TODO");
    }
};
