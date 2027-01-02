# L1/L2: monotonic stack, walking the array twice so the end can see the start -- O(n).
# L3: two stacks -- waiting for a first greater value, then for a second -- O(n).


def next_greater_circular(nums: List[int]) -> List[int]:
    n = len(nums)
    answer = [-1] * n
    stack = []  # indices waiting for a greater value; values decrease upwards
    for k in range(2 * n):
        i = k % n
        x = nums[i]
        while stack and nums[stack[-1]] < x:
            answer[stack.pop()] = x
        if k < n:
            stack.append(i)  # on the second lap we only resolve, never wait again
    return answer


def second_greater(nums: List[int]) -> List[int]:
    answer = [-1] * len(nums)
    first = []   # waiting for their first greater value
    second = []  # have seen one greater value, waiting for the second
    for i, x in enumerate(nums):
        while second and nums[second[-1]] < x:
            answer[second.pop()] = x
        # x is the first greater value for these; move them over keeping their order,
        # so `second` stays decreasing from bottom to top
        moved = []
        while first and nums[first[-1]] < x:
            moved.append(first.pop())
        second.extend(reversed(moved))
        first.append(i)
    return answer
