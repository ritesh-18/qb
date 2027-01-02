// Group Anagrams.
// L1/L2 groupAnagrams: key each word by its 26 letter counts; groups keep first-appearance order.
//    O(total letters) time.
// L2 anagramKey: the counts joined by ','. O(len).
// L3 AnagramIndex: key -> list of words. add O(len), remove O(len + group size),
//    anagramsOf O(len + group size), groupCount O(1).

namespace {

string keyOf(const string& word) {
    array<int, 26> counts{};
    for (char c : word) counts[c - 'a']++;
    string key;
    for (int i = 0; i < 26; i++) {
        if (i) key += ',';
        key += to_string(counts[i]);
    }
    return key;
}

}  // namespace

class Solution {
public:
    vector<vector<string>> groupAnagrams(vector<string>& words) {
        unordered_map<string, int> groupOf;  // key -> index into groups
        vector<vector<string>> groups;
        for (const string& w : words) {
            auto [it, isNew] = groupOf.try_emplace(keyOf(w), (int)groups.size());
            if (isNew) groups.emplace_back();
            groups[it->second].push_back(w);
        }
        return groups;
    }

    string anagramKey(string& word) { return keyOf(word); }
};

class AnagramIndex {
    unordered_map<string, vector<string>> groups;

public:
    AnagramIndex() {}

    void add(string& word) { groups[keyOf(word)].push_back(word); }

    bool remove(string& word) {
        auto it = groups.find(keyOf(word));
        if (it == groups.end()) return false;
        auto& g = it->second;
        auto pos = find(g.begin(), g.end(), word);
        if (pos == g.end()) return false;
        g.erase(pos);
        if (g.empty()) groups.erase(it);  // don't leave empty groups behind
        return true;
    }

    vector<string> anagramsOf(string& word) {
        auto it = groups.find(keyOf(word));
        return it == groups.end() ? vector<string>{} : it->second;
    }

    int groupCount() { return (int)groups.size(); }
};
