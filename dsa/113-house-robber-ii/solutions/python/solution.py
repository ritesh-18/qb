# L1 + L2: houses 0 and n-1 can't both be robbed, so take the better of two straight
#          streets (0..n-2 and 1..n-1), each a rolling DP; O(n) time, O(1) space.
# L3: tree DP, each node yields (best if robbed, best if skipped); iterative post-order,
#     O(n) time and space, safe for deep chains.


def _check(x):
    if isinstance(x, bool) or not isinstance(x, (int, float)) or not math.isfinite(x) or x < 0:
        raise ValueError("amounts must be non-negative numbers")


def _rob_range(nums, lo, hi):
    skip, take = 0, 0
    for i in range(lo, hi + 1):
        skip, take = take, max(take, skip + nums[i])
    return take


def rob_circle(nums: List[int]) -> int:
    for x in nums:
        _check(x)
    n = len(nums)
    if n == 0:
        return 0
    if n == 1:
        return nums[0]
    return max(_rob_range(nums, 0, n - 2), _rob_range(nums, 1, n - 1))


def rob_tree(root: Optional['TreeNode']) -> int:
    if root is None:
        return 0
    order, stack = [], [root]
    while stack:  # pre-order: every parent comes before its children
        node = stack.pop()
        _check(node.val)
        order.append(node)
        if node.left:
            stack.append(node.left)
        if node.right:
            stack.append(node.right)

    best = {}  # id(node) -> (with node, without node)
    for node in reversed(order):
        lw, lo = best.pop(id(node.left), (0, 0))
        rw, ro = best.pop(id(node.right), (0, 0))
        best[id(node)] = (node.val + lo + ro, max(lw, lo) + max(rw, ro))
    return max(best[id(root)])
