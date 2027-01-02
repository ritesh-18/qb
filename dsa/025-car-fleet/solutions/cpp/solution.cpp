// Car Fleet.
// L1/L2 carFleet: sort cars by position, closest to the target first; a car that arrives strictly later
//    than the fleet ahead starts a new fleet. O(n log n).
// L3 collisionTimes: scan from the front car backwards with a stack of cars that could be hit; drop
//    cars we can't catch, or that merge away before we'd reach them. O(n).

class Solution {
public:
    int carFleet(int target, vector<int>& position, vector<int>& speed) {
        if (position.size() != speed.size()) throw invalid_argument("position and speed lengths differ");
        int n = position.size();
        unordered_set<int> seen;
        for (int i = 0; i < n; i++) {
            int p = position[i];
            if (p < 0 || p >= target) throw invalid_argument("position " + to_string(p) + " out of range");
            if (speed[i] <= 0) throw invalid_argument("speed must be positive");
            if (!seen.insert(p).second) throw invalid_argument("duplicate position " + to_string(p));
        }
        vector<int> order(n);
        iota(order.begin(), order.end(), 0);
        sort(order.begin(), order.end(), [&](int a, int b) { return position[a] > position[b]; });

        int fleets = 0;
        double slowestAhead = 0;  // arrival time of the fleet directly ahead
        for (int i : order) {
            double time = double(target - position[i]) / speed[i];
            if (time > slowestAhead) {
                fleets++;
                slowestAhead = time;
            }
        }
        return fleets;
    }

    vector<double> collisionTimes(vector<vector<int>>& cars) {
        int n = cars.size();
        vector<double> answer(n, -1);
        vector<int> stack;  // cars ahead that car i might hit, nearest on top
        for (int i = n - 1; i >= 0; i--) {
            double p = cars[i][0], v = cars[i][1];
            while (!stack.empty()) {
                int j = stack.back();
                double pj = cars[j][0], vj = cars[j][1];
                if (v <= vj) {  // can't catch j
                    stack.pop_back();
                    continue;
                }
                double t = (pj - p) / (v - vj);
                if (answer[j] > 0 && t > answer[j]) {  // j merged ahead before we reach it
                    stack.pop_back();
                    continue;
                }
                answer[i] = t;
                break;
            }
            stack.push_back(i);
        }
        return answer;
    }
};
