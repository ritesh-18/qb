# Quickselect with a random pivot and a three-way split (greater / equal / smaller), so runs of
# equal values and sorted inputs stay O(n) expected. Works on copies: the caller's list is untouched.
# L1/L2 find_kth_largest: O(n) expected.
# L3 kth_largest_distinct: dedupe with a set, then quickselect, O(n) expected.
#    k_largest: quickselect the k-th largest value, keep everything above it plus enough copies
#    of it, and sort just those k values, O(n + k log k).
import random


def _check_int(k, lo, hi) -> None:
    if isinstance(k, bool) or not isinstance(k, (int, float)) or \
            (isinstance(k, float) and not k.is_integer()) or k < lo or k > hi:
        raise ValueError(f'k must be an integer from {lo} to {hi}')


def _kth_largest(values: List[int], k: int) -> int:
    """The k-th largest (1-based) of values, duplicates counted."""
    while True:
        pivot = random.choice(values)
        bigger = [v for v in values if v > pivot]
        if k <= len(bigger):
            values = bigger
            continue
        equal = sum(1 for v in values if v == pivot)
        if k <= len(bigger) + equal:
            return pivot
        k -= len(bigger) + equal
        values = [v for v in values if v < pivot]


def find_kth_largest(nums: List[int], k: float) -> int:
    _check_int(k, 1, len(nums))
    return _kth_largest(nums, int(k))


def kth_largest_distinct(nums: List[int], k: int) -> Optional[int]:
    _check_int(k, 1, math.inf)
    distinct = list(set(nums))
    if len(distinct) < k:
        return None
    return _kth_largest(distinct, int(k))


def k_largest(nums: List[int], k: int) -> List[int]:
    _check_int(k, 0, len(nums))
    k = int(k)
    if k == 0:
        return []
    cutoff = _kth_largest(nums, k)
    top = [v for v in nums if v > cutoff]
    top += [cutoff] * (k - len(top))
    top.sort(reverse=True)
    return top
