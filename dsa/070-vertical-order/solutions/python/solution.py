# BFS visits each column top to bottom and same-row nodes left to right, so appending in BFS
# order already gives vertical order. Columns form a contiguous range [min_col, max_col].
# L1/L2 vertical_order: O(n), iterative, fine for deep trees.
# L3 vertical_traversal: same BFS, then sort each column by (row, value). O(n log n).


def _bfs(root: Optional['TreeNode']):
    """Yields (col, row, val) in BFS order."""
    queue = deque([(root, 0, 0)] if root else [])
    while queue:
        node, col, row = queue.popleft()
        yield col, row, node.val
        if node.left:
            queue.append((node.left, col - 1, row + 1))
        if node.right:
            queue.append((node.right, col + 1, row + 1))


def vertical_order(root: Optional['TreeNode']) -> List[List[int]]:
    by_col: Dict[int, List[int]] = defaultdict(list)
    for col, _, val in _bfs(root):
        by_col[col].append(val)
    if not by_col:
        return []
    return [by_col[c] for c in range(min(by_col), max(by_col) + 1)]


def vertical_traversal(root: Optional['TreeNode']) -> List[List[int]]:
    by_col: Dict[int, List[Tuple[int, int]]] = defaultdict(list)
    for col, row, val in _bfs(root):
        by_col[col].append((row, val))
    if not by_col:
        return []
    return [[val for _, val in sorted(by_col[c])] for c in range(min(by_col), max(by_col) + 1)]
