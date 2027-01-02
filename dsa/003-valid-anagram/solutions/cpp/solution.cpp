// Valid Anagram.
// L1 isAnagram: 26 letter counts. O(n) time, O(1) space.
// L2 findAnagrams: fixed-size sliding window with a running count of mismatched letters. O(n + m).
// L3 isAnagramUnicode: decode UTF-8 to code points, compose base + combining accent (NFC for the
//    Latin-1 accented letters; the C++ standard library has no full Unicode normaliser), then
//    compare code point counts. O(n).

namespace {

vector<char32_t> codePoints(const string& s) {
    vector<char32_t> out;
    for (size_t i = 0; i < s.size();) {
        unsigned char c = s[i];
        int len = c < 0x80 ? 1 : c < 0xE0 ? 2 : c < 0xF0 ? 3 : 4;
        char32_t cp = len == 1 ? c : len == 2 ? c & 0x1F : len == 3 ? c & 0x0F : c & 0x07;
        for (int k = 1; k < len && i + k < s.size(); k++) cp = (cp << 6) | (s[i + k] & 0x3F);
        out.push_back(cp);
        i += len;
    }
    return out;
}

// Canonical compositions of the Latin-1 letters: mark -> (bases, composed letters).
const vector<tuple<char32_t, u32string, u32string>> COMPOSITIONS = {
    {0x0300, U"AEIOUaeiou", U"ÀÈÌÒÙàèìòù"},     // grave
    {0x0301, U"AEIOUYaeiouy", U"ÁÉÍÓÚÝáéíóúý"}, // acute
    {0x0302, U"AEIOUaeiou", U"ÂÊÎÔÛâêîôû"},     // circumflex
    {0x0303, U"ANOano", U"ÃÑÕãñõ"},             // tilde
    {0x0308, U"AEIOUaeiouy", U"ÄËÏÖÜäëïöüÿ"},   // diaeresis
    {0x030A, U"Aa", U"Åå"},                     // ring above
    {0x0327, U"Cc", U"Çç"},                     // cedilla
};

vector<char32_t> nfc(const string& s) {
    vector<char32_t> out;
    for (char32_t cp : codePoints(s)) {
        if (!out.empty()) {
            bool composed = false;
            for (auto& [mark, bases, letters] : COMPOSITIONS) {
                if (mark != cp) continue;
                size_t k = bases.find(out.back());
                if (k != u32string::npos) { out.back() = letters[k]; composed = true; }
                break;
            }
            if (composed) continue;
        }
        out.push_back(cp);
    }
    return out;
}

}  // namespace

class Solution {
public:
    bool isAnagram(string& s, string& t) {
        if (s.size() != t.size()) return false;
        array<int, 26> counts{};
        for (size_t i = 0; i < s.size(); i++) {
            counts[s[i] - 'a']++;
            counts[t[i] - 'a']--;
        }
        return all_of(counts.begin(), counts.end(), [](int c) { return c == 0; });
    }

    vector<int> findAnagrams(string& s, string& p) {
        int m = p.size(), n = s.size();
        if (m == 0 || m > n) return {};
        // diff[c] = count of c in the window - count of c in p; mismatched = letters with diff != 0.
        array<int, 26> diff{};
        for (char c : p) diff[c - 'a']--;
        int mismatched = count_if(diff.begin(), diff.end(), [](int d) { return d != 0; });
        auto bump = [&](int c, int delta) {
            int before = diff[c];
            diff[c] += delta;
            if (before == 0) mismatched++;
            else if (diff[c] == 0) mismatched--;
        };

        vector<int> out;
        for (int i = 0; i < n; i++) {
            bump(s[i] - 'a', +1);
            if (i >= m) bump(s[i - m] - 'a', -1);
            if (i >= m - 1 && mismatched == 0) out.push_back(i - m + 1);
        }
        return out;
    }

    bool isAnagramUnicode(string& s, string& t) {
        unordered_map<char32_t, int> counts;
        for (char32_t c : nfc(s)) counts[c]++;
        for (char32_t c : nfc(t)) {
            auto it = counts.find(c);
            if (it == counts.end()) return false;
            if (--it->second == 0) counts.erase(it);
        }
        return counts.empty();
    }
};
