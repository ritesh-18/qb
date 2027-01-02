// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.

class Solution {
public:
    // L1, L2. L1: groups in order of first appearance; words keep input order.
    vector<vector<string>> groupAnagrams(vector<string>& words) {
        throw logic_error("TODO");
    }

    // L2. L2: 26 letter counts joined by ','.
    string anagramKey(string& word) {
        throw logic_error("TODO");
    }
};

// L3. L3: a live index of words grouped by anagram class.
class AnagramIndex {
public:
    AnagramIndex() {
    }

    void add(string& word) {
        throw logic_error("TODO");
    }

    bool remove(string& word) {
        throw logic_error("TODO");
    }

    vector<string> anagramsOf(string& word) {
        throw logic_error("TODO");
    }

    int groupCount() { // a getter in TypeScript
        throw logic_error("TODO");
    }
};
