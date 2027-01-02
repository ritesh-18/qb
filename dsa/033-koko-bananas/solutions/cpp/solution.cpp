// Koko Eating Bananas (binary search on the answer).
// L1/L2 minEatingSpeed: smallest speed in [1, max pile] with hoursAt(speed) <= h. O(n log max).
// L3 minSpeedOnTime: smallest speed in [1, 10^7] that arrives in time, computed in exact integer
//    hundredths of an hour. O(n log 10^7).

class Solution {
    static long long hoursAt(const vector<int>& piles, long long k) {
        long long hours = 0;
        for (int p : piles) hours += (p + k - 1) / k;
        return hours;
    }

public:
    int minEatingSpeed(vector<int>& piles, long long h) {
        if (piles.empty()) throw RangeError("piles must not be empty");
        if (h < (long long)piles.size()) throw RangeError("h must be at least piles.length");
        // At max speed every pile takes one hour; hoursAt only goes down as k grows.
        long long lo = 1, hi = *max_element(piles.begin(), piles.end());
        while (lo < hi) {
            long long mid = lo + (hi - lo) / 2;
            if (hoursAt(piles, mid) <= h) hi = mid;
            else lo = mid + 1;
        }
        return (int)lo;
    }

    int minSpeedOnTime(vector<int>& dist, double hour) {
        const long long MAX_SPEED = 10'000'000;
        const long long budget = (long long)floor(hour * 100 + 0.5);  // hundredths of an hour
        int n = dist.size();

        auto canArrive = [&](long long s) {
            long long whole = 0;  // whole hours used by every ride but the last
            for (int i = 0; i < n - 1; i++) {
                whole += (dist[i] + s - 1) / s;
                if (whole * 100 >= budget) return false;  // no time left for the last ride
            }
            long long left = budget - whole * 100;  // hundredths left for the last ride
            // Need last / s <= left / 100, i.e. 100 * last <= left * s.
            return 100LL * dist[n - 1] <= left * s;
        };

        if (!canArrive(MAX_SPEED)) return -1;
        long long lo = 1, hi = MAX_SPEED;
        while (lo < hi) {
            long long mid = lo + (hi - lo) / 2;
            if (canArrive(mid)) hi = mid;
            else lo = mid + 1;
        }
        return (int)lo;
    }
};
