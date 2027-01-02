// 080 · Meeting Rooms II
// L1/L2 canAttendMeetings: sort by start, check neighbours. O(n log n).
// minMeetingRooms: sweep sorted starts against sorted ends. O(n log n).
// L3 assignRooms: min-heap of busy rooms by end time + min-heap of free room numbers. O(n log n).

class Solution {
    static void check(const vector<vector<int>>& intervals) {
        for (auto& iv : intervals)
            if (!(iv[0] < iv[1])) throw invalid_argument("invalid meeting: need start < end");
    }

public:
    bool canAttendMeetings(vector<vector<int>>& intervals) {
        check(intervals);
        vector<vector<int>> sorted = intervals;
        sort(sorted.begin(), sorted.end());
        for (size_t i = 1; i < sorted.size(); i++)
            if (sorted[i][0] < sorted[i - 1][1]) return false;
        return true;
    }

    int minMeetingRooms(vector<vector<int>>& intervals) {
        check(intervals);
        vector<int> starts, ends;
        for (auto& iv : intervals) {
            starts.push_back(iv[0]);
            ends.push_back(iv[1]);
        }
        sort(starts.begin(), starts.end());
        sort(ends.begin(), ends.end());
        int inUse = 0, best = 0;
        size_t j = 0;
        for (int s : starts) {
            while (ends[j] <= s) {  // that meeting has handed its room back
                j++;
                inUse--;
            }
            best = max(best, ++inUse);
        }
        return best;
    }

    vector<int> assignRooms(vector<vector<int>>& intervals) {
        check(intervals);
        int n = intervals.size();
        vector<int> order(n);
        iota(order.begin(), order.end(), 0);
        sort(order.begin(), order.end(), [&](int a, int b) {
            return intervals[a][0] != intervals[b][0] ? intervals[a][0] < intervals[b][0] : a < b;
        });
        using P = pair<int, int>;  // (end, room)
        priority_queue<P, vector<P>, greater<P>> busy;
        priority_queue<int, vector<int>, greater<int>> freeRooms;
        vector<int> room(n);
        int opened = 0;
        for (int i : order) {
            while (!busy.empty() && busy.top().first <= intervals[i][0]) {
                freeRooms.push(busy.top().second);
                busy.pop();
            }
            int r;
            if (!freeRooms.empty()) {
                r = freeRooms.top();
                freeRooms.pop();
            } else {
                r = opened++;
            }
            room[i] = r;
            busy.push({intervals[i][1], r});
        }
        return room;
    }
};
