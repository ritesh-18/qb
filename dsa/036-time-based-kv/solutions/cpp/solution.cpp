// Time Based Key-Value Store.
// Each key keeps its versions sorted by timestamp.
// set: O(1) append for in-order timestamps; a late arrival is a binary search plus an O(n) insert,
//    and an equal timestamp overwrites.
// get: upper bound - 1, O(log n). history: [lower bound of from, upper bound of to), O(log n + output).

class TimeMap {
    unordered_map<string, vector<Version>> data;

    static bool byTime(const Version& v, int t) { return v.timestamp < t; }

    static vector<Version>::iterator lowerBound(vector<Version>& vs, int t) {  // first >= t
        return lower_bound(vs.begin(), vs.end(), t, byTime);
    }
    static vector<Version>::iterator upperBound(vector<Version>& vs, int t) {  // first > t
        return upper_bound(vs.begin(), vs.end(), t, [](int t, const Version& v) { return t < v.timestamp; });
    }

public:
    TimeMap() {}

    void set(string& key, string& value, int timestamp) {
        auto& versions = data[key];
        if (versions.empty() || versions.back().timestamp < timestamp) {
            versions.push_back({timestamp, value});  // the usual in-order case
            return;
        }
        auto it = lowerBound(versions, timestamp);
        if (it != versions.end() && it->timestamp == timestamp) it->value = value;  // overwrite
        else versions.insert(it, {timestamp, value});                              // late arrival
    }

    string get(string& key, int timestamp) {
        auto found = data.find(key);
        if (found == data.end()) return "";
        auto& versions = found->second;
        auto it = upperBound(versions, timestamp);  // last version with timestamp <= t is just before
        return it == versions.begin() ? "" : prev(it)->value;
    }

    vector<Version> history(string& key, int from, int to) {
        if (from > to) throw RangeError("from must be <= to");
        auto found = data.find(key);
        if (found == data.end()) return {};
        auto& versions = found->second;
        return vector<Version>(lowerBound(versions, from), upperBound(versions, to));
    }
};
