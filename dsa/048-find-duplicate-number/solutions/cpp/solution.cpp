// Find the Duplicate Number.
// L1/L2 findDuplicate: index i is a node whose next is nums[i]; index 0 is never a target, so it heads a
//    "list" whose cycle starts at the duplicate. Floyd's algorithm: O(n) time, O(1) space, no writes.
// L3 findAllDuplicates: use the array as counters, adding n to slot v - 1 for each value v; a slot above
//    2n was hit twice. ((x - 1) % n) + 1 recovers and restores the originals. O(n) time, O(1) extra.

class Solution {
public:
    int findDuplicate(vector<int>& nums) {
        int slow = nums[0], fast = nums[nums[0]];
        while (slow != fast) {
            slow = nums[slow];
            fast = nums[nums[fast]];
        }
        slow = 0;
        while (slow != fast) {
            slow = nums[slow];
            fast = nums[fast];
        }
        return slow;
    }

    vector<int> findAllDuplicates(vector<int>& nums) {
        int n = nums.size();
        for (int i = 0; i < n; i++) {
            int v = (nums[i] - 1) % n + 1;
            nums[v - 1] += n;  // at most 3n, fits in an int for the allowed sizes
        }
        vector<int> out;
        for (int i = 0; i < n; i++) {
            if (nums[i] > 2 * n) out.push_back(i + 1);
            nums[i] = (nums[i] - 1) % n + 1;  // restore
        }
        return out;
    }
};
