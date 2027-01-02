# L1: dict-of-children trie; insert/search/starts_with are O(len(word)).
# L2: each node keeps a pass count (words through it) and an end count (words ending
#     there), so counts are O(len) and erase drops a branch once its pass count hits 0.
# L3: suggest walks the prefix node in sorted (lexicographic) DFS order and stops at k;
#     match_pattern is a DFS that fans out over every child on '.'.


class _Node:
    __slots__ = ("children", "passes", "end")

    def __init__(self):
        self.children = {}
        self.passes = 0
        self.end = 0


class Trie:
    def __init__(self):
        self._root = _Node()

    def insert(self, word: str) -> None:
        node = self._root
        node.passes += 1
        for ch in word:
            nxt = node.children.get(ch)
            if nxt is None:
                nxt = node.children[ch] = _Node()
            nxt.passes += 1
            node = nxt
        node.end += 1

    def search(self, word: str) -> bool:
        return self.count_words_equal_to(word) > 0

    def starts_with(self, prefix: str) -> bool:
        return self.count_words_starting_with(prefix) > 0

    @property
    def size(self) -> int:
        return self._root.passes

    def count_words_equal_to(self, word: str) -> int:
        node = self._walk(word)
        return node.end if node else 0

    def count_words_starting_with(self, prefix: str) -> int:
        node = self._walk(prefix)
        return node.passes if node else 0

    def erase(self, word: str) -> bool:
        if self.count_words_equal_to(word) == 0:
            return False
        node = self._root
        node.passes -= 1
        for ch in word:
            nxt = node.children[ch]
            nxt.passes -= 1
            if nxt.passes == 0:
                del node.children[ch]  # nothing else lives below: drop the branch
                return True
            node = nxt
        node.end -= 1
        return True

    def suggest(self, prefix: str, k: int) -> List[str]:
        out = []
        start = self._walk(prefix)
        if start is None or k <= 0:
            return out
        stack = [(start, prefix)]
        while stack and len(out) < k:
            node, path = stack.pop()
            if node.end > 0:
                out.append(path)
            # push in reverse so the smallest child is popped first
            for ch in sorted(node.children, reverse=True):
                stack.append((node.children[ch], path + ch))
        return out

    def match_pattern(self, pattern: str) -> bool:
        stack = [(self._root, 0)]
        while stack:
            node, i = stack.pop()
            if i == len(pattern):
                if node.end > 0:
                    return True
                continue
            ch = pattern[i]
            if ch == ".":
                stack.extend((child, i + 1) for child in node.children.values())
            elif ch in node.children:
                stack.append((node.children[ch], i + 1))
        return False

    def _walk(self, s):
        node = self._root
        for ch in s:
            node = node.children.get(ch)
            if node is None:
                return None
        return node
