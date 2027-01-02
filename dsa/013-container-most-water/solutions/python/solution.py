# L1/L2: two pointers from the widest container; always move the shorter side -- O(n).
# L3: the same sweep, remembering the pair, or using real x positions as widths -- O(n).


def max_area(heights: List[int]) -> int:
    i, j = 0, len(heights) - 1
    best = 0
    while i < j:
        hi, hj = heights[i], heights[j]
        best = max(best, min(hi, hj) * (j - i))
        # the shorter line can't do better with any narrower partner, so drop it
        if hi < hj:
            i += 1
        else:
            j -= 1
    return best


def max_area_pair(heights: List[int]) -> Optional[List[int]]:
    if len(heights) < 2:
        return None
    i, j = 0, len(heights) - 1
    best, pair = -1, [0, 1]
    while i < j:
        area = min(heights[i], heights[j]) * (j - i)
        if area > best:
            best, pair = area, [i, j]
        if heights[i] < heights[j]:
            i += 1
        else:
            j -= 1
    return pair


def max_area_positioned(xs: List[int], heights: List[int]) -> int:
    if len(xs) != len(heights):
        raise ValueError("xs and heights must have the same length")
    if any(not xs[k] > xs[k - 1] for k in range(1, len(xs))):
        raise ValueError("xs must be strictly increasing")
    i, j = 0, len(heights) - 1
    best = 0
    while i < j:
        best = max(best, min(heights[i], heights[j]) * (xs[j] - xs[i]))
        if heights[i] < heights[j]:
            i += 1
        else:
            j -= 1
    return best
