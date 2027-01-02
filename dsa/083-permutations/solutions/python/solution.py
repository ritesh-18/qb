# L1 permute: backtracking with a `used` mask. O(n * n!).
# L2 next_permutation: find the pivot from the right, swap with the rightmost larger value,
# reverse the suffix. O(n) time, in place.
# L3 permute_unique: sort, and skip a value when an equal value just before it is unused. O(n * n!).


def permute(nums: List[int]) -> List[List[int]]:
    if len(set(nums)) != len(nums):
        raise ValueError("permute: nums must be distinct (use permute_unique for duplicates)")
    return _permutations(nums, skip_duplicates=False)


def next_permutation(nums: List[int]) -> None:
    i = len(nums) - 2
    while i >= 0 and nums[i] >= nums[i + 1]:
        i -= 1
    if i >= 0:
        j = len(nums) - 1
        while nums[j] <= nums[i]:
            j -= 1
        nums[i], nums[j] = nums[j], nums[i]
    nums[i + 1:] = nums[i + 1:][::-1]


def permute_unique(nums: List[int]) -> List[List[int]]:
    return _permutations(sorted(nums), skip_duplicates=True)


def _permutations(nums: List[int], skip_duplicates: bool) -> List[List[int]]:
    n = len(nums)
    out: List[List[int]] = []
    cur: List[int] = []
    used = [False] * n

    def go() -> None:
        if len(cur) == n:
            out.append(cur[:])
            return
        for i in range(n):
            if used[i]:
                continue
            # Same value as the previous copy, which is unused: this branch was already explored.
            if skip_duplicates and i > 0 and nums[i] == nums[i - 1] and not used[i - 1]:
                continue
            used[i] = True
            cur.append(nums[i])
            go()
            cur.pop()
            used[i] = False

    go()
    return out
