# BFS one level at a time: each pass turns the current level into the next. O(n), no recursion.
# L1/L2 level_order: collect each level's values left to right.
# L3 zigzag_level_order: same walk, reversing every other level's values.


def level_order(root: Optional['TreeNode']) -> List[List[int]]:
    result = []
    level = [root] if root else []
    while level:
        result.append([node.val for node in level])
        level = [child for node in level for child in (node.left, node.right) if child]
    return result


def zigzag_level_order(root: Optional['TreeNode']) -> List[List[int]]:
    result = level_order(root)
    for i in range(1, len(result), 2):
        result[i].reverse()
    return result
