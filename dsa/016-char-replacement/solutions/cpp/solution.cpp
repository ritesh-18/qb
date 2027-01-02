// Longest Repeating Character Replacement (uppercase A-Z).
// L1/L2 characterReplacement: sliding window valid while length - maxFreq <= k. maxFreq never
//    decreases, so the window only slides or grows; its final size is the answer. O(n) time, O(1) space.
// L3 characterReplacementWindow: one exact window per target letter (26 passes), keeping the
//    leftmost longest, then pick the window's most frequent letter. O(26 n).

namespace {

void checkK(int k) {
    if (k < 0) throw invalid_argument("k must be a non-negative integer");
}

}  // namespace

class Solution {
public:
    int characterReplacement(string& s, int k) {
        checkK(k);
        array<int, 26> count{};
        int left = 0, maxFreq = 0;
        for (int right = 0; right < (int)s.size(); right++) {
            maxFreq = max(maxFreq, ++count[s[right] - 'A']);
            if (right - left + 1 - maxFreq > k) count[s[left++] - 'A']--;
        }
        return (int)s.size() - left;
    }

    optional<ReplacementWindow> characterReplacementWindow(string& s, int k) {
        checkK(k);
        int n = s.size();
        if (n == 0) return nullopt;
        int bestLen = 0, bestStart = 0;
        for (int t = 0; t < 26; t++) {
            int left = 0, others = 0;  // others = window characters that are not the target letter
            for (int right = 0; right < n; right++) {
                if (s[right] - 'A' != t) others++;
                while (others > k)
                    if (s[left++] - 'A' != t) others--;
                int len = right - left + 1;
                if (len > bestLen || (len == bestLen && left < bestStart)) {
                    bestLen = len;
                    bestStart = left;
                }
            }
        }
        // The most frequent letter in the window needs the fewest replacements.
        array<int, 26> count{};
        for (int i = bestStart; i < bestStart + bestLen; i++) count[s[i] - 'A']++;
        int letter = max_element(count.begin(), count.end()) - count.begin();
        return ReplacementWindow{bestStart, bestLen, string(1, char('A' + letter))};
    }
};
