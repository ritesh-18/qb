// Write your solution here. The tests call these methods; keep the class names and method signatures.
// <bits/stdc++.h> is included and `using namespace std;` is on. Throw invalid_argument (or RangeError)
// for invalid input: the tests expect a RangeError. Return nullopt / nullptr where the tests expect null.
// TypeError and SyntaxError exception types are provided too, for tests that expect those.
//
// Note: L3 is TypeScript/JavaScript-only in C++ for now: its tests split text in the middle of an emoji (a lone UTF-16 surrogate), which a C++ std::string cannot hold.

class Solution {
public:
    // L1, L2, L3. L1: '<length>#<string>' for each string, concatenated.
    string encode(vector<string>& strs) {
        throw logic_error("TODO");
    }

    // L1, L2. L1 (L2: O(n), throws SyntaxError on malformed input).
    vector<string> decode(string& encoded) {
        throw logic_error("TODO");
    }
};

// L3. L3: decodes data that arrives in arbitrary chunks.
class StreamDecoder {
public:
    StreamDecoder() {
    }

    vector<string> push(string& chunk) {
        throw logic_error("TODO");
    }

    void end() {
        throw logic_error("TODO");
    }
};
