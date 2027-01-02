// Longest Substring Without Repeating Characters (a character is one UTF-16 code unit).
// L1/L2: sliding window; lastSeen[c] lets the left edge jump past the previous copy. O(n) time,
//    O(alphabet) space.
// L3 longestWithAtMostKDistinct: shrink from the left while the window has more than k distinct
//    characters. O(n) time.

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

// [start, length] of the leftmost longest window with no repeats.
pair<int, int> longestUniqueWindow(const u16string& s) {
    vector<int> lastSeen(65536, -1);
    int left = 0, bestStart = 0, bestLen = 0;
    for (int right = 0; right < (int)s.size(); right++) {
        char16_t c = s[right];
        if (lastSeen[c] >= left) left = lastSeen[c] + 1;  // never moves backwards
        lastSeen[c] = right;
        if (right - left + 1 > bestLen) {
            bestLen = right - left + 1;
            bestStart = left;
        }
    }
    return {bestStart, bestLen};
}

}  // namespace

class Solution {
public:
    int lengthOfLongestSubstring(string& s) { return longestUniqueWindow(toUtf16(s)).second; }

    string longestUniqueSubstring(string& s) {
        u16string u = toUtf16(s);
        auto [start, len] = longestUniqueWindow(u);
        return toUtf8(u.substr(start, len));
    }

    int longestWithAtMostKDistinct(string& s, int k) {
        if (k < 0) throw invalid_argument("k must be a non-negative integer");
        if (k == 0) return 0;
        u16string u = toUtf16(s);
        vector<int> count(65536, 0);
        int distinct = 0, left = 0, best = 0;
        for (int right = 0; right < (int)u.size(); right++) {
            if (count[u[right]]++ == 0) distinct++;
            while (distinct > k)
                if (--count[u[left++]] == 0) distinct--;
            best = max(best, right - left + 1);
        }
        return best;
    }
};
