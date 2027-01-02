# L1: reachable iff the furthest reach is the last index, O(n) time, O(1) space.
# L2: greedy scan tracking the furthest reachable index, O(n) time, O(1) space.
# L3: BFS over indices with a visited array (handles cycles), O(n) time and space.


def furthest_reach(nums: List[int]) -> int:
    if len(nums) == 0:
        raise ValueError("nums must not be empty")
    last = len(nums) - 1
    reach = 0
    i = 0
    while i <= reach and i <= last:
        reach = max(reach, i + nums[i])
        if reach >= last:
            return last
        i += 1
    return reach


def can_jump(nums: List[int]) -> bool:
    return furthest_reach(nums) == len(nums) - 1


def can_reach_zero(arr: List[int], start: int) -> bool:
    if (
        isinstance(start, bool)
        or not isinstance(start, (int, float))
        or start != int(start)
        or not 0 <= start < len(arr)
    ):
        raise ValueError("start must be an index inside the array")
    start = int(start)
    n = len(arr)
    seen = [False] * n
    seen[start] = True
    queue = deque([start])
    while queue:
        i = queue.popleft()
        step = arr[i]
        if step == 0:
            return True
        for j in (i + step, i - step):
            if 0 <= j < n and not seen[j]:
                seen[j] = True
                queue.append(j)
    return False
