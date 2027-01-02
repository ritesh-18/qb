# L1/L2 kth_smallest: iterative in-order walk that stops at the k-th visit. O(h + k).
# L3 OrderStatisticTree: an unbalanced BST where every node stores its subtree size, so k-th smallest
#    steers straight down in O(h). insert/delete are O(h) and iterative, so degenerate (chain) trees are fine.


def _check_k(k, n: Optional[int] = None) -> None:
    if isinstance(k, bool) or not isinstance(k, (int, float)) or k != int(k) or k < 1 or (n is not None and k > n):
        raise ValueError(f"k out of range: {k}")


def kth_smallest(root: Optional['TreeNode'], k: float) -> int:
    _check_k(k)
    stack = []
    node = root
    remaining = k
    while node or stack:
        while node:
            stack.append(node)
            node = node.left
        top = stack.pop()
        remaining -= 1
        if remaining == 0:
            return top.val
        node = top.right
    raise ValueError(f"k = {k} is larger than the number of nodes")


class _OSNode:
    __slots__ = ("val", "left", "right", "size")

    def __init__(self, val: int):
        self.val = val
        self.left = None
        self.right = None
        self.size = 1  # nodes in this subtree, including this one


def _size(node: Optional[_OSNode]) -> int:
    return node.size if node else 0


class OrderStatisticTree:
    def __init__(self, values: Iterable[int] = None):
        self._root = None
        for v in values or ():
            self.insert(v)

    @property
    def size(self) -> int:
        return _size(self._root)

    def _has(self, val: int) -> bool:
        node = self._root
        while node:
            if val == node.val:
                return True
            node = node.left if val < node.val else node.right
        return False

    def insert(self, val: int) -> bool:
        if self._has(val):  # check first, so sizes are only bumped on a real insert
            return False
        new = _OSNode(val)
        if self._root is None:
            self._root = new
            return True
        node = self._root
        while True:
            node.size += 1
            if val < node.val:
                if node.left is None:
                    node.left = new
                    return True
                node = node.left
            else:
                if node.right is None:
                    node.right = new
                    return True
                node = node.right

    def delete(self, val: int) -> bool:
        if not self._has(val):
            return False
        parent, node = None, self._root
        while node.val != val:  # walk down, shrinking every subtree that will lose a node
            node.size -= 1
            parent, node = node, (node.left if val < node.val else node.right)
        if node.left and node.right:
            # Two children: copy the in-order successor's value here, then unlink the successor.
            node.size -= 1
            parent, succ = node, node.right
            while succ.left:
                succ.size -= 1
                parent, succ = succ, succ.left
            node.val = succ.val
            node = succ
        child = node.left or node.right
        if parent is None:
            self._root = child
        elif parent.left is node:
            parent.left = child
        else:
            parent.right = child
        return True

    def kth_smallest(self, k: int) -> int:
        _check_k(k, self.size)
        node = self._root
        while node:
            left = _size(node.left)
            if k <= left:
                node = node.left
            elif k == left + 1:
                return node.val
            else:
                k -= left + 1
                node = node.right
        raise RuntimeError("unreachable: sizes are inconsistent")
