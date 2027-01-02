// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.

class Solution {
public:
    // L1, L2. L1 + L2: each account is [name, ...emails]. Returns merged accounts as [name, ...sorted emails].
    vector<vector<string>> accountsMerge(vector<vector<string>>& accounts) {
        throw logic_error("TODO");
    }
};

// L3.
class AccountIndex {
public:
    AccountIndex() {
    }

    void add(string& name, vector<string>& emails) {
        throw logic_error("TODO");
    }

    optional<vector<string>> accountOf(string& email) {
        throw logic_error("TODO");
    }

    int count() { // a getter in TypeScript
        throw logic_error("TODO");
    }

    vector<vector<string>> snapshot() {
        throw logic_error("TODO");
    }
};
