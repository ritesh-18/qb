// Capacity To Ship Packages Within D Days (binary search on the answer).
// L1/L2 shipWithinDays: smallest capacity in [max weight, total] whose greedy loading needs <= days.
//    O(n log(sum)).
// L3 shipSchedule: load greedily day by day at that minimum capacity. O(n log(sum)).

class Solution {
    static void validate(const vector<int>& weights, int days) {
        if (weights.empty()) throw RangeError("weights must not be empty");
        if (days < 1) throw RangeError("days must be an integer >= 1");
    }

    // Days needed at this capacity, loading greedily. Assumes capacity >= every weight.
    static long long daysNeeded(const vector<int>& weights, long long capacity) {
        long long days = 1, load = 0;
        for (int w : weights) {
            if (load + w > capacity) {
                days++;
                load = 0;
            }
            load += w;
        }
        return days;
    }

public:
    long long shipWithinDays(vector<int>& weights, int days) {
        validate(weights, days);
        long long lo = 0, hi = 0;  // heaviest package .. everything at once
        for (int w : weights) {
            lo = max(lo, (long long)w);
            hi += w;
        }
        while (lo < hi) {
            long long mid = lo + (hi - lo) / 2;
            if (daysNeeded(weights, mid) <= days) hi = mid;
            else lo = mid + 1;
        }
        return lo;
    }

    vector<vector<int>> shipSchedule(vector<int>& weights, int days) {
        long long capacity = shipWithinDays(weights, days);
        vector<vector<int>> plan;
        vector<int> today;
        long long load = 0;
        for (int w : weights) {
            if (load + w > capacity) {
                plan.push_back(move(today));
                today.clear();
                load = 0;
            }
            today.push_back(w);
            load += w;
        }
        plan.push_back(move(today));
        return plan;
    }
};
