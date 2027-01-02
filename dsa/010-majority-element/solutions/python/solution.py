# L1/L2: Boyer-Moore voting, then a verification pass -- O(n) time, O(1) space.
# L3: Misra-Gries with k - 1 counters, then verify the survivors -- O(n * k) time, O(k) space.


def boyer_moore_candidate(nums: List[int]) -> Optional[int]:
    candidate = None
    count = 0
    for x in nums:
        if count == 0:
            candidate, count = x, 1
        elif x == candidate:
            count += 1
        else:
            count -= 1
    return candidate


def majority_element(nums: List[int]) -> Optional[int]:
    candidate = boyer_moore_candidate(nums)
    if candidate is None:
        return None
    # the candidate is only guaranteed correct IF a majority exists, so check it
    return candidate if nums.count(candidate) * 2 > len(nums) else None


def majority_elements_k(nums: List[int], k: float) -> List[int]:
    if not float(k).is_integer() or k < 2:
        raise ValueError(f"k must be an integer >= 2, got {k}")
    k = int(k)
    counters = {}
    for x in nums:
        if x in counters:
            counters[x] += 1
        elif len(counters) < k - 1:
            counters[x] = 1
        else:
            # no free slot: cancel k distinct values at once
            counters = {y: c - 1 for y, c in counters.items() if c > 1}

    actual = dict.fromkeys(counters, 0)
    for x in nums:
        if x in actual:
            actual[x] += 1
    return sorted(y for y, c in actual.items() if c * k > len(nums))
