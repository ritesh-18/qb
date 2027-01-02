# L1/L2 right_side_view: BFS by levels; the last node of each level is the one seen from the right. O(n).
# L3 vertical_order: BFS carrying a column number (left -1, right +1). BFS already visits top to bottom and
#    left to right within a row, so appending in visit order is enough. Columns are contiguous. O(n).


def right_side_view(root: Optional['TreeNode']) -> List[int]:
    view = []
    level = [root] if root else []
    while level:
        view.append(level[-1].val)
        level = [child for node in level for child in (node.left, node.right) if child]
    return view


def vertical_order(root: Optional['TreeNode']) -> List[List[int]]:
    if root is None:
        return []
    columns = defaultdict(list)
    queue = deque([(root, 0)])
    while queue:
        node, col = queue.popleft()
        columns[col].append(node.val)
        if node.left:
            queue.append((node.left, col - 1))
        if node.right:
            queue.append((node.right, col + 1))
    return [columns[c] for c in range(min(columns), max(columns) + 1)]
