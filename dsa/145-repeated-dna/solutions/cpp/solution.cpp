// 145 · Repeated DNA Sequences
// Rolling polynomial hash (mod 2^61 - 1) over every window of length k. The first repeat of
// a hash is confirmed character by character before it is reported; genuine collisions keep
// a list of distinct windows and are compared exactly. Expected O(n) per k.
// L1: k = 10. L2: any k. L3 longestDupSubstring: binary search on the length. O(n log n).
// Characters are UTF-16 code units (as in TypeScript), so input is converted first.

class Solution {
    static u16string toUtf16(const string& in) {
        u16string out;
        for (size_t i = 0; i < in.size();) {
            unsigned char c = in[i];
            int extra = c < 0x80 ? 0 : c < 0xE0 ? 1 : c < 0xF0 ? 2 : 3;
            uint32_t cp = extra == 0 ? c : c & (0x3F >> extra);
            for (int k = 1; k <= extra && i + k < in.size(); k++) cp = (cp << 6) | (in[i + k] & 0x3F);
            i += extra + 1;
            if (cp >= 0x10000) {
                cp -= 0x10000;
                out.push_back(char16_t(0xD800 + (cp >> 10)));
                out.push_back(char16_t(0xDC00 + (cp & 0x3FF)));
            } else {
                out.push_back(char16_t(cp));
            }
        }
        return out;
    }

    static string toUtf8(const u16string& s) {
        string out;
        for (size_t i = 0; i < s.size(); i++) {
            uint32_t cp = s[i];
            if (cp >= 0xD800 && cp < 0xDC00 && i + 1 < s.size() && s[i + 1] >= 0xDC00 && s[i + 1] < 0xE000)
                cp = 0x10000 + ((cp - 0xD800) << 10) + (s[++i] - 0xDC00);
            if (cp < 0x80) {
                out += char(cp);
            } else if (cp < 0x800) {
                out += char(0xC0 | cp >> 6);
                out += char(0x80 | (cp & 0x3F));
            } else if (cp < 0x10000) {
                out += char(0xE0 | cp >> 12);
                out += char(0x80 | (cp >> 6 & 0x3F));
                out += char(0x80 | (cp & 0x3F));
            } else {
                out += char(0xF0 | cp >> 18);
                out += char(0x80 | (cp >> 12 & 0x3F));
                out += char(0x80 | (cp >> 6 & 0x3F));
                out += char(0x80 | (cp & 0x3F));
            }
        }
        return out;
    }

    static constexpr uint64_t MOD = (1ULL << 61) - 1, BASE = 1'000'003;

    static uint64_t mulmod(uint64_t a, uint64_t b) {
        __uint128_t p = (__uint128_t)a * b;
        uint64_t r = (uint64_t)(p & MOD) + (uint64_t)(p >> 61);
        return r >= MOD ? r - MOD : r;
    }

    // Start of one occurrence of every distinct length-k window that occurs at least twice,
    // in the order their second occurrence is found.
    static vector<int> repeatedStarts(const u16string& s, int k) {
        int n = s.size();
        vector<int> out;
        if (k > n) return out;
        uint64_t pow = 1;  // BASE^(k-1)
        for (int i = 0; i < k - 1; i++) pow = mulmod(pow, BASE);
        // hash -> list of (start, already reported) for the distinct windows with that hash
        unordered_map<uint64_t, vector<pair<int, bool>>> seen;
        seen.reserve(n);
        uint64_t h = 0;
        for (int i = 0; i < n; i++) {
            if (i >= k) h = (h + MOD - mulmod(s[i - k], pow)) % MOD;
            h = (mulmod(h, BASE) + s[i]) % MOD;
            if (i < k - 1) continue;
            int start = i - k + 1;
            auto& bucket = seen[h];
            // Already reported and no collision seen: trust the 61-bit hash. A false match
            // could only hide a result, never invent one, and skipping the compare keeps
            // inputs like "aaaa..." linear.
            if (bucket.size() == 1 && bucket[0].second) continue;
            bool matched = false;
            for (auto& [st, reported] : bucket)
                if (s.compare(st, k, s, start, k) == 0) {
                    if (!reported) {
                        reported = true;
                        out.push_back(st);
                    }
                    matched = true;
                    break;
                }
            if (!matched) bucket.push_back({start, false});
        }
        return out;
    }

public:
    vector<string> findRepeatedDnaSequences(string& s) { return findRepeatedSubstrings(s, 10); }

    vector<string> findRepeatedSubstrings(string& text, int k) {
        if (k < 1) throw invalid_argument("k must be a positive integer");
        u16string s = toUtf16(text);
        vector<string> out;
        for (int st : repeatedStarts(s, k)) out.push_back(toUtf8(s.substr(st, k)));
        sort(out.begin(), out.end());
        return out;
    }

    string longestDupSubstring(string& text) {
        u16string s = toUtf16(text);
        int lo = 1, hi = (int)s.size() - 1;
        u16string best;
        while (lo <= hi) {
            int mid = (lo + hi) / 2;
            vector<int> starts = repeatedStarts(s, mid);
            if (!starts.empty()) {
                best = s.substr(starts[0], mid);
                lo = mid + 1;
            } else {
                hi = mid - 1;
            }
        }
        return toUtf8(best);
    }
};
