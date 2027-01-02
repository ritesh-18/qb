# L1/L2: implicit BFS by layers (greedy), O(n) time, O(1) space; -1 when stuck.
# L3: same layers, remembering the index that produced each layer's furthest reach,
#     O(n) time, O(answer) extra space.


def _check_non_empty(nums):
    if len(nums) == 0:
        raise ValueError("nums must not be empty")


def min_jumps(nums: List[int]) -> int:
    _check_non_empty(nums)
    last = len(nums) - 1
    jumps = 0
    layer_end = 0  # furthest index reachable with `jumps` jumps
    furthest = 0  # furthest index reachable with `jumps + 1` jumps
    for i in range(last):
        furthest = max(furthest, i + nums[i])
        if i == layer_end:
            if furthest <= i:  # next layer is empty: stuck
                return -1
            jumps += 1
            layer_end = furthest
            if layer_end >= last:
                break
    return jumps


def jump_path(nums: List[int]) -> Optional[List[int]]:
    _check_non_empty(nums)
    last = len(nums) - 1
    path = []  # path[k] = index we jump from to enter layer k + 1
    layer_end = furthest = best_index = 0
    for i in range(last):
        if i + nums[i] > furthest:
            furthest, best_index = i + nums[i], i
        if i == layer_end:
            if furthest <= i:
                return None
            path.append(best_index)
            layer_end = furthest
            if layer_end >= last:
                break
    path.append(last)
    return path
