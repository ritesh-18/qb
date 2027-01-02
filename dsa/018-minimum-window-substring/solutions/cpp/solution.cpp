// Minimum Window Substring (characters are UTF-16 code units).
// L1/L2 minWindow: sliding window; need[c] = copies still needed (negative = spare), `missing` = total
//    still needed. Grow right, shrink left past spares. O(|s| + |t|) time.
// L3 minWindowSubsequence: scan forward until t matches as a subsequence (fixing the end), then scan
//    backward for the latest start; restart from start + 1. O(|s| |t|) time, O(1) extra space.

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

}  // namespace

class Solution {
public:
    string minWindow(string& s8, string& t8) {
        u16string s = toUtf16(s8), t = toUtf16(t8);
        if (t.empty() || t.size() > s.size()) return "";
        vector<int> need(65536, 0);
        for (char16_t c : t) need[c]++;
        int missing = t.size();
        int left = 0, bestStart = 0, bestLen = INT_MAX;
        for (int right = 0; right < (int)s.size(); right++) {
            if (need[s[right]]-- > 0) missing--;
            if (missing > 0) continue;
            while (need[s[left]] < 0) need[s[left++]]++;  // drop spare characters
            if (right - left + 1 < bestLen) {
                bestLen = right - left + 1;
                bestStart = left;
            }
            // Give up the leftmost required character and look for the next window.
            need[s[left++]]++;
            missing++;
        }
        return bestLen == INT_MAX ? "" : toUtf8(s.substr(bestStart, bestLen));
    }

    string minWindowSubsequence(string& s8, string& t8) {
        u16string s = toUtf16(s8), t = toUtf16(t8);
        int n = s.size(), m = t.size();
        if (m == 0) return "";
        int bestStart = -1, bestLen = INT_MAX;
        int i = 0;
        while (i < n) {
            int j = 0;
            for (; i < n; i++)
                if (s[i] == t[j] && ++j == m) break;
            if (j < m) break;  // no more matches to the right
            int end = i;
            for (j = m - 1; i >= 0; i--)
                if (s[i] == t[j] && --j < 0) break;
            int start = i;
            if (end - start + 1 < bestLen) {
                bestLen = end - start + 1;
                bestStart = start;
            }
            i = start + 1;
        }
        return bestStart == -1 ? "" : toUtf8(s.substr(bestStart, bestLen));
    }
};
