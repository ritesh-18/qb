// L1/L2 TimeMap: per key, a list of versions sorted by timestamp. set appends in O(1) when in order
//   (binary search + insert for late arrivals); get is an upper-bound binary search, O(log n).
// L3 history: lower bound of `from` to upper bound of `to`, O(log n + output).
import java.util.*;

class TimeMap {
    private final Map<String, ArrayList<Version>> data = new HashMap<>();

    public TimeMap() {
    }

    /** First index with timestamp > t. */
    private static int upperBound(List<Version> versions, long t) {
        int lo = 0, hi = versions.size();
        while (lo < hi) {
            int mid = (lo + hi) >>> 1;
            if (versions.get(mid).timestamp <= t) lo = mid + 1;
            else hi = mid;
        }
        return lo;
    }

    /** First index with timestamp >= t. */
    private static int lowerBound(List<Version> versions, long t) {
        return upperBound(versions, t - 1);
    }

    public void set(String key, String value, int timestamp) {
        ArrayList<Version> versions = data.computeIfAbsent(key, k -> new ArrayList<>());
        if (versions.isEmpty() || versions.get(versions.size() - 1).timestamp < timestamp) {
            versions.add(new Version(timestamp, value)); // the normal, in-order case
            return;
        }
        int i = lowerBound(versions, timestamp);
        if (versions.get(i).timestamp == timestamp) versions.set(i, new Version(timestamp, value)); // overwrite
        else versions.add(i, new Version(timestamp, value)); // late arrival: O(n) shift
    }

    public String get(String key, int timestamp) {
        List<Version> versions = data.get(key);
        if (versions == null) return "";
        int i = upperBound(versions, timestamp) - 1; // last version with timestamp <= t
        return i >= 0 ? versions.get(i).value : "";
    }

    public Version[] history(String key, int from, int to) {
        if (from > to) throw new IllegalArgumentException("from must be <= to");
        List<Version> versions = data.get(key);
        if (versions == null) return new Version[0];
        List<Version> out = new ArrayList<>();
        for (Version v : versions.subList(lowerBound(versions, from), upperBound(versions, to)))
            out.add(new Version(v.timestamp, v.value)); // copies, so callers can't change our state
        return out.toArray(new Version[0]);
    }
}
