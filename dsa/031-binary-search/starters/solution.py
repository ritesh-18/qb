# Write your solution here. The tests call these functions and classes; keep their names.
# snake_case or camelCase names both work. Raise ValueError for invalid input (the tests expect a RangeError).
# Common imports (typing, collections, heapq, bisect, math, itertools, functools) are already available.
#
# Constants from the question: OUT_OF_BOUNDS (define them yourself if you need them).


def binary_search(nums: List[int], target: int) -> int:  # L1, L2
    """L1 (and L2: must be O(log n)). Index of target in a sorted, duplicate-free array, or -1.
    """
    raise NotImplementedError


def search_insert(nums: List[int], target: int) -> int:  # L2
    """L2. First index i with nums[i] >= target (nums.length if none). nums may contain duplicates.
    """
    raise NotImplementedError


def search_unknown_size(reader: 'ArrayReader', target: int) -> int:  # L3
    """L3. Index of target in the hidden array, or -1, using O(log k) reads.
    """
    raise NotImplementedError
