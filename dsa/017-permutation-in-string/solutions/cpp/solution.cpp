// Permutation in String (characters are UTF-16 code units).
// Both levels: a window of size |p| slides over s; diff[c] = count in p - count in window, and `wrong`
// counts characters with diff != 0, so each step is O(1). O(n + m) time, O(alphabet) space.

namespace {

// The bridge passes UTF-8; the problem counts UTF-16 code units (like JavaScript's s[i]).
u16string toUtf16(const string& s) {
    u16string out;
    out.reserve(s.size());
    for (size_t i = 0; i < s.size();) {
        unsigned char c = s[i];
        int len = c < 0x80 ? 1 : c < 0xE0 ? 2 : c < 0xF0 ? 3 : 4;
        char32_t cp = len == 1 ? c : len == 2 ? c & 0x1F : len == 3 ? c & 0x0F : c & 0x07;
        for (int k = 1; k < len && i + k < s.size(); k++) cp = (cp << 6) | (s[i + k] & 0x3F);
        i += len;
        if (cp >= 0x10000) {
            cp -= 0x10000;
            out += char16_t(0xD800 + (cp >> 10));
            out += char16_t(0xDC00 + (cp & 0x3FF));
        } else {
            out += char16_t(cp);
        }
    }
    return out;
}

string toUtf8(const u16string& s) {
    string out;
    for (size_t i = 0; i < s.size(); i++) {
        char32_t cp = s[i];
        if (cp >= 0xD800 && cp < 0xDC00 && i + 1 < s.size() && s[i + 1] >= 0xDC00 && s[i + 1] < 0xE000)
            cp = 0x10000 + ((cp - 0xD800) << 10) + (s[++i] - 0xDC00);
        if (cp < 0x80) out += char(cp);
        else if (cp < 0x800) out += {char(0xC0 | cp >> 6), char(0x80 | (cp & 0x3F))};
        else if (cp < 0x10000)
            out += {char(0xE0 | cp >> 12), char(0x80 | (cp >> 6 & 0x3F)), char(0x80 | (cp & 0x3F))};
        else
            out += {char(0xF0 | cp >> 18), char(0x80 | (cp >> 12 & 0x3F)), char(0x80 | (cp >> 6 & 0x3F)),
                    char(0x80 | (cp & 0x3F))};
    }
    return out;
}

// Calls onMatch(start) for every anagram of p in s; stops early when it returns true.
template <class F>
void scanAnagrams(const u16string& s, const u16string& p, F onMatch) {
    int m = p.size(), n = s.size();
    if (m > n) return;
    vector<int> diff(65536, 0);
    int wrong = 0;
    auto bump = [&](char16_t c, int delta) {
        int before = diff[c];
        diff[c] += delta;
        if (before == 0) wrong++;
        else if (diff[c] == 0) wrong--;
    };
    for (int i = 0; i < m; i++) {
        bump(p[i], +1);
        bump(s[i], -1);
    }
    if (wrong == 0 && onMatch(0)) return;
    for (int right = m; right < n; right++) {
        bump(s[right], -1);     // enters the window
        bump(s[right - m], +1); // leaves the window
        if (wrong == 0 && onMatch(right - m + 1)) return;
    }
}

}  // namespace

class Solution {
public:
    bool checkInclusion(string& s1, string& s2) {
        bool found = false;
        scanAnagrams(toUtf16(s2), toUtf16(s1), [&](int) { return found = true; });
        return found;
    }

    vector<int> findAnagrams(string& s, string& p) {
        u16string us = toUtf16(s), up = toUtf16(p);
        vector<int> result;
        if (up.empty()) {
            for (int i = 0; i <= (int)us.size(); i++) result.push_back(i);
            return result;
        }
        scanAnagrams(us, up, [&](int start) {
            result.push_back(start);
            return false;
        });
        return result;
    }
};
