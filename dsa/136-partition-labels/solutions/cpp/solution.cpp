// 136 · Partition Labels
// Record each character's last index, then scan: a piece ends when the scan reaches the
// furthest last-index of anything seen in it. O(n) time, O(distinct characters) space.
// Any characters are allowed and lengths count UTF-16 code units (as in TypeScript), so
// the UTF-8 input is converted to UTF-16 first.

class Solution {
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

public:
    vector<int> partitionLabels(string& text) {
        u16string s = toUtf16(text);
        int n = s.size();
        vector<int> last(1 << 16, -1);  // indexed by code unit
        for (int i = 0; i < n; i++) last[s[i]] = i;
        vector<int> sizes;
        int start = 0, end = 0;
        for (int i = 0; i < n; i++) {
            end = max(end, last[s[i]]);
            if (i == end) {
                sizes.push_back(end - start + 1);
                start = i + 1;
            }
        }
        return sizes;
    }
};
