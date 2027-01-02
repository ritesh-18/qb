# L1/L2 serialize/deserialize: level order with "#" for missing children, trailing "#" trimmed.
# Both directions are iterative (queue with a read pointer), so depth doesn't matter. O(n) each.
# L3 serialize_bst: iterative preorder, values only. deserialize_bst: O(n) rebuild with a
# monotonic stack; a larger value becomes the right child of the deepest ancestor smaller than it.

NULL = '#'


def serialize(root: Optional['TreeNode']) -> str:
    out: List[str] = []
    queue = deque([root])
    while queue:
        node = queue.popleft()
        if node is None:
            out.append(NULL)
            continue
        out.append(str(node.val))
        queue.append(node.left)
        queue.append(node.right)
    while out and out[-1] == NULL:
        out.pop()
    return ','.join(out)


def _num(token: str):
    value = float(token)
    return int(value) if value.is_integer() else value


def deserialize(data: str) -> Optional['TreeNode']:
    if data == '':
        return None
    tokens = data.split(',')

    def make(i: int) -> Optional['TreeNode']:
        if i >= len(tokens) or tokens[i] == NULL:
            return None
        return TreeNode(_num(tokens[i]))

    root = make(0)
    if root is None:
        return None
    queue = deque([root])
    i = 1
    while i < len(tokens) and queue:
        node = queue.popleft()
        node.left = make(i)
        node.right = make(i + 1)
        i += 2
        if node.left:
            queue.append(node.left)
        if node.right:
            queue.append(node.right)
    return root


def serialize_bst(root: Optional['TreeNode']) -> str:
    out: List[str] = []
    stack = [root] if root else []
    while stack:
        node = stack.pop()
        out.append(str(node.val))
        if node.right:
            stack.append(node.right)
        if node.left:
            stack.append(node.left)
    return ','.join(out)


def deserialize_bst(data: str) -> Optional['TreeNode']:
    if data == '':
        return None
    vals = [_num(t) for t in data.split(',')]
    root = TreeNode(vals[0])
    stack = [root]
    for v in vals[1:]:
        node = TreeNode(v)
        parent = stack[-1]
        if v < parent.val:
            parent.left = node
        else:
            while stack and stack[-1].val < v:
                parent = stack.pop()
            parent.right = node
        stack.append(node)
    return root
