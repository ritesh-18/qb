// Next Greater Element (circular) and Second Greater Element (monotonic stacks).
// L1/L2 nextGreaterCircular: walk the array twice with a stack of indices waiting for a greater value;
//    the second lap only resolves. O(n) time, O(n) space.
// L3 secondGreater: two stacks, `first` (waiting for one greater value) and `second` (seen one); moving
//    a block from first to second keeps second decreasing. O(n) time.

class Solution {
public:
    vector<long long> nextGreaterCircular(vector<long long>& nums) {
        int n = nums.size();
        vector<long long> answer(n, -1);
        vector<int> stack;
        for (int k = 0; k < 2 * n; k++) {
            int i = k % n;
            while (!stack.empty() && nums[stack.back()] < nums[i]) {
                answer[stack.back()] = nums[i];
                stack.pop_back();
            }
            if (k < n) stack.push_back(i);
        }
        return answer;
    }

    vector<int> secondGreater(vector<int>& nums) {
        int n = nums.size();
        vector<int> answer(n, -1);
        vector<int> first, second, moved;
        for (int i = 0; i < n; i++) {
            int x = nums[i];
            while (!second.empty() && nums[second.back()] < x) {
                answer[second.back()] = x;
                second.pop_back();
            }
            // x is the first greater value for these; move them over in their original order.
            while (!first.empty() && nums[first.back()] < x) {
                moved.push_back(first.back());
                first.pop_back();
            }
            while (!moved.empty()) {
                second.push_back(moved.back());
                moved.pop_back();
            }
            first.push_back(i);
        }
        return answer;
    }
};
