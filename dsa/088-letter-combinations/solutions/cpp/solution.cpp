// 088 · Letter Combinations of a Phone Number
// L1 letterCombinations: backtracking over the keypad groups. O(4^n · n).
// L2 countLetterCombinations: product of group sizes. O(n).
//    letterCombinationAt: read k as a mixed-radix number, last digit fastest. O(n).
// L3 validWords: trie of dictionary words of the right length, walked together with the
//    keypad letters; a missing child prunes the whole subtree.

class Solution {
    static vector<string> lettersFor(const string& digits) {
        static const string KEYPAD[10] = {"", "", "abc", "def", "ghi", "jkl", "mno", "pqrs", "tuv", "wxyz"};
        vector<string> out;
        for (char d : digits) {
            if (d < '2' || d > '9') throw invalid_argument(string("invalid digit: ") + d);
            out.push_back(KEYPAD[d - '0']);
        }
        return out;
    }

    struct TrieNode {
        array<int, 26> next;
        int word = -1;  // index into the dictionary, or -1
        TrieNode() { next.fill(-1); }
    };

public:
    vector<string> letterCombinations(string& digits) {
        vector<string> groups = lettersFor(digits);
        vector<string> out;
        if (groups.empty()) return out;
        string buf;
        function<void(size_t)> go = [&](size_t i) {
            if (i == groups.size()) {
                out.push_back(buf);
                return;
            }
            for (char ch : groups[i]) {
                buf.push_back(ch);
                go(i + 1);
                buf.pop_back();
            }
        };
        go(0);
        return out;
    }

    long long countLetterCombinations(string& digits) {
        vector<string> groups = lettersFor(digits);
        if (groups.empty()) return 0;
        long long prod = 1;
        for (auto& g : groups) prod *= g.size();
        return prod;
    }

    string letterCombinationAt(string& digits, long long k) {
        vector<string> groups = lettersFor(digits);
        long long total = countLetterCombinations(digits);
        if (k < 0 || k >= total) throw invalid_argument("k out of range");
        string out(groups.size(), ' ');
        for (int i = (int)groups.size() - 1; i >= 0; i--) {
            long long len = groups[i].size();
            out[i] = groups[i][k % len];
            k /= len;
        }
        return out;
    }

    vector<string> validWords(string& digits, vector<string>& dictionary) {
        vector<string> groups = lettersFor(digits);
        vector<string> found;
        if (groups.empty()) return found;
        vector<TrieNode> trie(1);
        for (int w = 0; w < (int)dictionary.size(); w++) {
            const string& word = dictionary[w];
            if (word.size() != groups.size()) continue;
            int node = 0;
            bool ok = true;
            for (char ch : word) {
                if (ch < 'a' || ch > 'z') { ok = false; break; }  // can never be typed
                int& nxt = trie[node].next[ch - 'a'];
                if (nxt == -1) {
                    nxt = trie.size();
                    trie.emplace_back();
                }
                node = trie[node].next[ch - 'a'];
            }
            if (ok) trie[node].word = w;
        }
        function<void(int, size_t)> go = [&](int node, size_t i) {
            if (i == groups.size()) {
                if (trie[node].word != -1) found.push_back(dictionary[trie[node].word]);
                return;
            }
            for (char ch : groups[i]) {
                int nxt = trie[node].next[ch - 'a'];
                if (nxt != -1) go(nxt, i + 1);
            }
        };
        go(0, 0);
        return found;  // sorted and unique: letters are tried in order, one word per leaf
    }
};
