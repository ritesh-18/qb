# L1/L2: per key, parallel lists of timestamps (sorted) and values; get is a bisect -- O(log n).
# L3: out-of-order sets insert at the bisect position (O(n) shift), same timestamp overwrites;
#     history slices between the lower and upper bounds -- O(log n + answer).


class TimeMap:
    def __init__(self):
        self._times = {}   # key -> sorted timestamps
        self._values = {}  # key -> values, aligned with _times

    def set(self, key: str, value: str, timestamp: int) -> None:
        times = self._times.setdefault(key, [])
        values = self._values.setdefault(key, [])
        if not times or times[-1] < timestamp:  # the normal, in-order case: O(1) append
            times.append(timestamp)
            values.append(value)
            return
        i = bisect_left(times, timestamp)
        if i < len(times) and times[i] == timestamp:
            values[i] = value  # overwrite
        else:
            times.insert(i, timestamp)  # late arrival
            values.insert(i, value)

    def get(self, key: str, timestamp: int) -> str:
        times = self._times.get(key)
        if not times:
            return ""
        i = bisect_right(times, timestamp) - 1  # last version with timestamp <= t
        return self._values[key][i] if i >= 0 else ""

    def history(self, key: str, from_: int, to: int) -> List[dict]:
        if from_ > to:
            raise ValueError("from must be <= to")
        times = self._times.get(key)
        if not times:
            return []
        lo, hi = bisect_left(times, from_), bisect_right(times, to)
        values = self._values[key]
        return [{"timestamp": times[i], "value": values[i]} for i in range(lo, hi)]
