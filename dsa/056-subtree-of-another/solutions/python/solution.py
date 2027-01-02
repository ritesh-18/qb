# L1/L2 is_subtree: serialise both trees in pre-order with None markers (an unambiguous encoding where
#    every subtree is one contiguous slice), then search with KMP. O(n + m), no recursion.
# L3 find_duplicate_subtrees: give each distinct (value, left id, right id) shape a small integer id,
#    bottom-up; report a node the second time its id appears. O(n).


def _serialize(root: Optional['TreeNode']) -> List[Optional[int]]:
    out = []
    stack = [root]
    while stack:
        node = stack.pop()
        if node is None:
            out.append(None)
            continue
        out.append(node.val)
        stack.append(node.right)
        stack.append(node.left)
    return out


def _contains(text: list, pattern: list) -> bool:
    fail = [0] * len(pattern)
    k = 0
    for i in range(1, len(pattern)):
        while k and pattern[i] != pattern[k]:
            k = fail[k - 1]
        if pattern[i] == pattern[k]:
            k += 1
        fail[i] = k
    k = 0
    for x in text:
        while k and x != pattern[k]:
            k = fail[k - 1]
        if x == pattern[k]:
            k += 1
            if k == len(pattern):
                return True
    return False


def is_subtree(root: Optional['TreeNode'], sub: Optional['TreeNode']) -> bool:
    if sub is None:
        return True
    if root is None:
        return False
    return _contains(_serialize(root), _serialize(sub))


def find_duplicate_subtrees(root: Optional['TreeNode']) -> List['TreeNode']:
    order = []
    stack = [root] if root else []
    while stack:
        node = stack.pop()
        order.append(node)
        if node.left:
            stack.append(node.left)
        if node.right:
            stack.append(node.right)

    id_of = {}
    id_by_key = {}
    seen = Counter()
    result = []
    for node in reversed(order):
        key = (node.val, id_of.get(node.left, 0), id_of.get(node.right, 0))
        shape = id_by_key.setdefault(key, len(id_by_key) + 1)  # 0 means "no child"
        id_of[node] = shape
        seen[shape] += 1
        if seen[shape] == 2:
            result.append(node)
    return result
