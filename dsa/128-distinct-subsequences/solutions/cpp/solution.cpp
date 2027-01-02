// 128 · Distinct Subsequences
// L1 numDistinct: ways[j] = ways to form t[..j]; scan s once, updating j downwards.
//    O(|s| · |t|) time, O(|t|) space. numDistinctMod: the same mod 1e9+7.
// L3 SubsequenceCounter: the same update streamed chunk by chunk, touching only the
//    positions in t of each incoming character. countDistinctSubsequences: each new
//    character doubles the count minus what its previous occurrence already added. O(n).
// Characters are UTF-16 code units (as the problem states), so inputs are converted first.

static u16string toUtf16(const string& in) {
    u16string out;
    for (size_t i = 0; i < in.size();) {
        unsigned char c = in[i];
        int extra = c < 0x80 ? 0 : c < 0xE0 ? 1 : c < 0xF0 ? 2 : 3;
        uint32_t cp = extra == 0 ? c : c & (0x3F >> extra);
        for (int k = 1; k <= extra && i + k < in.size(); k++) cp = (cp << 6) | (in[i + k] & 0x3F);
        i += extra + 1;
        if (cp >= 0x10000) {  // surrogate pair
            cp -= 0x10000;
            out.push_back(char16_t(0xD800 + (cp >> 10)));
            out.push_back(char16_t(0xDC00 + (cp & 0x3FF)));
        } else {
            out.push_back(char16_t(cp));
        }
    }
    return out;
}

class Solution {
    static constexpr int MOD = 1'000'000'007;

public:
    long long numDistinct(string& sText, string& tText) {
        u16string s = toUtf16(sText), t = toUtf16(tText);
        size_t n = t.size();
        vector<long long> ways(n + 1, 0);
        ways[0] = 1;
        for (size_t i = 0; i < s.size(); i++)
            for (size_t j = min(n, i + 1); j >= 1; j--)
                if (t[j - 1] == s[i]) ways[j] += ways[j - 1];
        return ways[n];
    }

    int numDistinctMod(string& sText, string& tText) {
        u16string s = toUtf16(sText), t = toUtf16(tText);
        size_t n = t.size();
        vector<int> ways(n + 1, 0);
        ways[0] = 1;
        for (size_t i = 0; i < s.size(); i++)
            for (size_t j = min(n, i + 1); j >= 1; j--)
                if (t[j - 1] == s[i]) ways[j] = (ways[j] + ways[j - 1]) % MOD;
        return ways[n];
    }

    int countDistinctSubsequences(string& text) {
        long long total = 1;  // includes the empty subsequence
        unordered_map<char16_t, long long> lastContribution;
        for (char16_t ch : toUtf16(text)) {
            long long& last = lastContribution[ch];
            long long added = (total - last + MOD) % MOD;
            last = (last + added) % MOD;
            total = (total + added) % MOD;
        }
        return (total - 1 + MOD) % MOD;
    }
};

class SubsequenceCounter {
    static constexpr int MOD = 1'000'000'007;
    vector<int> ways;
    unordered_map<char16_t, vector<int>> positions;  // 1-based indexes j with t[j-1] == ch, descending

public:
    SubsequenceCounter(string& tText) {
        u16string t = toUtf16(tText);
        ways.assign(t.size() + 1, 0);
        ways[0] = 1;
        for (size_t j = t.size(); j >= 1; j--) positions[t[j - 1]].push_back(j);
    }

    void push(string& chunk) {
        for (char16_t ch : toUtf16(chunk)) {
            auto it = positions.find(ch);
            if (it == positions.end()) continue;  // a character not in t changes nothing
            for (int j : it->second) ways[j] = (ways[j] + ways[j - 1]) % MOD;
        }
    }

    int count() { return ways.back(); }
};
