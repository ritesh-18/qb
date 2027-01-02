# L1/L2: interleave copies (A -> A' -> B -> B' ...) so the copy of X is X.next; set randoms,
#        then unzip and restore the original -- O(n) time, O(1) extra space, no recursion.
# L3: iterative DFS mapping every original node to a fresh copy, then wire left/right/random
#     through the map -- O(n) time and space.


def copy_random_list(head: Optional['RandomNode']) -> Optional['RandomNode']:
    if not head:
        return None
    n = head
    while n:  # 1. insert each copy right after its original
        n.next = RandomNode(n.val, n.next)
        n = n.next.next
    n = head
    while n:  # 2. the copy of X.random is X.random.next
        n.next.random = n.random.next if n.random else None
        n = n.next.next
    copy_head = head.next
    n = head
    while n:  # 3. separate the lists, restoring the original's next pointers
        copy = n.next
        n.next = copy.next
        copy.next = copy.next.next if copy.next else None
        n = n.next
    return copy_head


def copy_random_tree(root: Optional['RandomTreeNode']) -> Optional['RandomTreeNode']:
    if not root:
        return None
    copy_of = {}  # id(original) -> (original, copy)
    stack = [root]
    while stack:
        n = stack.pop()
        copy_of[id(n)] = (n, RandomTreeNode(n.val))
        if n.left:
            stack.append(n.left)
        if n.right:
            stack.append(n.right)

    def copy(node):
        return copy_of[id(node)][1] if node else None

    for orig, c in copy_of.values():
        c.left = copy(orig.left)
        c.right = copy(orig.right)
        c.random = copy(orig.random)
    return copy_of[id(root)][1]
