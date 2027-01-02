# L1/L2: treat i -> nums[i] as a linked list from index 0; the duplicate is where the cycle
#        starts, so Floyd's algorithm finds it -- O(n) time, O(1) space, no writes.
# L3: use the array as its own counter (add n to slot v - 1 per value v), read counts > 2n,
#     then restore every slot with ((x - 1) % n) + 1 -- O(n) time, O(1) extra space.


def find_duplicate(nums: List[int]) -> int:
    slow, fast = nums[0], nums[nums[0]]
    while slow != fast:
        slow = nums[slow]
        fast = nums[nums[fast]]
    slow = 0
    while slow != fast:
        slow = nums[slow]
        fast = nums[fast]
    return slow


def find_all_duplicates(nums: List[int]) -> List[int]:
    n = len(nums)
    for i in range(n):
        v = (nums[i] - 1) % n + 1  # original value, even if the slot was already bumped
        nums[v - 1] += n
    out = []
    for i in range(n):
        if nums[i] > 2 * n:
            out.append(i + 1)
        nums[i] = (nums[i] - 1) % n + 1  # restore
    return out
