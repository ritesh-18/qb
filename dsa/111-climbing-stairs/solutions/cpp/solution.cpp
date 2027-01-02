// 111 · Climbing Stairs
// L1 climbStairs: Fibonacci with two rolling values. O(n) time, O(1) space.
// L2 climbStairsMod: 2×2 matrix power [[1,1],[1,0]]^n mod m. O(log n).
// L3 climbStairsWithSteps: ways[i] = sum of ways[i - s]. O(n · |steps|).
//    listClimbs: backtracking over the sorted distinct step sizes.

class Solution {
    static void assertCount(long long n) {
        if (n < 0) throw invalid_argument("n must be a non-negative integer");
    }

    static vector<int> cleanSteps(const vector<int>& steps) {
        for (int s : steps)
            if (s < 1) throw invalid_argument("steps must be positive integers");
        vector<int> sizes = steps;
        sort(sizes.begin(), sizes.end());
        sizes.erase(unique(sizes.begin(), sizes.end()), sizes.end());
        return sizes;
    }

    using Mat = array<unsigned long long, 4>;
    static Mat mul(const Mat& a, const Mat& b, unsigned long long m) {
        // m < 2^31, so every product fits in 64 bits.
        return {(a[0] * b[0] + a[1] * b[2]) % m, (a[0] * b[1] + a[1] * b[3]) % m,
                (a[2] * b[0] + a[3] * b[2]) % m, (a[2] * b[1] + a[3] * b[3]) % m};
    }

public:
    long long climbStairs(int n) {
        assertCount(n);
        long long prev = 1, curr = 1;  // ways(i - 1), ways(i)
        for (int i = 2; i <= n; i++) {
            long long next = prev + curr;
            prev = curr;
            curr = next;
        }
        return curr;
    }

    int climbStairsMod(long long n, int mod) {
        assertCount(n);
        if (mod < 1) throw invalid_argument("mod must be a positive integer");
        unsigned long long m = mod;
        Mat result = {1, 0, 0, 1}, base = {1, 1, 1, 0};
        for (long long e = n; e > 0; e >>= 1) {
            if (e & 1) result = mul(result, base, m);
            base = mul(base, base, m);
        }
        return result[0] % m;
    }

    int climbStairsWithSteps(int n, vector<int>& steps) {
        assertCount(n);
        vector<int> sizes = cleanSteps(steps);
        vector<long long> ways(n + 1, 0);
        ways[0] = 1;
        for (int i = 1; i <= n; i++)
            for (int s : sizes) {
                if (s > i) break;
                ways[i] += ways[i - s];
            }
        return ways[n];
    }

    vector<vector<int>> listClimbs(int n, vector<int>& steps) {
        assertCount(n);
        vector<int> sizes = cleanSteps(steps);
        vector<vector<int>> out;
        vector<int> path;
        function<void(int)> go = [&](int left) {
            if (left == 0) {
                out.push_back(path);
                return;
            }
            for (int s : sizes) {
                if (s > left) break;
                path.push_back(s);
                go(left - s);
                path.pop_back();
            }
        };
        go(n);
        return out;
    }
};
