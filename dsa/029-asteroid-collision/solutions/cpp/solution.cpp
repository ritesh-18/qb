// Asteroid Collision (stack).
// L1/L2 asteroidCollision: survivors on a stack; a left-mover destroys smaller right-movers on top
//    until it dies or nothing is left to hit. Each asteroid is pushed and popped once: O(n).
// L3 robotCollisions: sort by position, keep a stack of alive right-movers; each left-mover fights
//    them nearest first. O(n log n).

class Solution {
public:
    vector<long long> asteroidCollision(vector<long long>& asteroids) {
        vector<long long> stack;
        for (long long a : asteroids) {
            if (a == 0) throw RangeError("asteroid size must be non-zero");
            bool alive = true;
            while (alive && a < 0 && !stack.empty() && stack.back() > 0) {
                long long top = stack.back();
                if (top < -a) stack.pop_back();  // top explodes, keep checking
                else {
                    if (top == -a) stack.pop_back();  // both explode
                    alive = false;
                }
            }
            if (alive) stack.push_back(a);
        }
        return stack;
    }

    vector<int> robotCollisions(vector<int>& positions, vector<int>& healths, string& directions) {
        int n = positions.size();
        if ((int)healths.size() != n || (int)directions.size() != n)
            throw RangeError("input lengths differ");
        vector<int> hp = healths;
        vector<int> order(n);
        iota(order.begin(), order.end(), 0);
        stable_sort(order.begin(), order.end(), [&](int a, int b) { return positions[a] < positions[b]; });

        vector<int> rightMovers;  // alive robots moving right
        for (int i : order) {
            if (directions[i] == 'R') {
                rightMovers.push_back(i);
                continue;
            }
            while (hp[i] > 0 && !rightMovers.empty()) {
                int j = rightMovers.back();
                if (hp[j] < hp[i]) {
                    rightMovers.pop_back();
                    hp[j] = 0;
                    hp[i]--;
                } else if (hp[j] > hp[i]) {
                    hp[i] = 0;
                    hp[j]--;
                } else {
                    rightMovers.pop_back();
                    hp[i] = hp[j] = 0;
                }
            }
        }
        vector<int> out;
        for (int h : hp)
            if (h > 0) out.push_back(h);
        return out;
    }
};
