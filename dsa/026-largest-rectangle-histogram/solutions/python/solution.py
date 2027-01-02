# L1/L2: monotonic stack of increasing bars; popping a bar fixes its widest rectangle -- O(n).
# L3: per row, column heights of consecutive 1s, then the histogram answer -- O(rows * cols).


def largest_rectangle_area(heights: List[int]) -> int:
    n = len(heights)
    stack = []  # indices of bars with increasing heights
    best = 0
    for i in range(n + 1):
        h = heights[i] if i < n else 0  # a height-0 sentinel flushes the stack at the end
        while stack and heights[stack[-1]] >= h:
            height = heights[stack.pop()]
            left = stack[-1] if stack else -1  # first shorter bar on the left
            best = max(best, height * (i - left - 1))
        stack.append(i)
    return best


def maximal_rectangle(grid: List[List[int]]) -> int:
    if not grid:
        return 0
    cols = len(grid[0])
    heights = [0] * cols
    best = 0
    for row in grid:
        if len(row) != cols:
            raise ValueError("grid rows must all have the same length")
        for c in range(cols):
            heights[c] = heights[c] + 1 if row[c] == 1 else 0
        best = max(best, largest_rectangle_area(heights))
    return best
