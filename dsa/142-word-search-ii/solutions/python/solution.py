# L1/L2: build a trie of all words, then run one backtracking DFS per start cell guided
#        by the trie. Found words are cleared from the trie and dead leaves pruned, so
#        shared prefixes are explored once. O(R * C * 4 * 3^(L-1)) worst case, L = max length.
# L3: the same search, recording the path of cells that spelled each word.

_DIRS = ((1, 0), (-1, 0), (0, 1), (0, -1))
_WORD = object()  # trie key for "a word ends here"; never collides with a board letter


def _build_trie(words):
    root = {}
    for w in words:
        if not w:
            continue
        node = root
        for ch in w:
            node = node.setdefault(ch, {})
        node[_WORD] = w
    return root


def _search(board, words, on_found):
    grid = [list(row) for row in board]  # work on a copy; visited cells become None
    rows = len(grid)
    cols = len(grid[0]) if rows else 0
    root = _build_trie(words)
    path = []

    def dfs(r, c, parent):
        ch = grid[r][c]
        node = parent.get(ch)
        if node is None:
            return
        path.append([r, c])
        word = node.pop(_WORD, None)
        if word is not None:
            on_found(word, [cell[:] for cell in path])  # report each word once
        grid[r][c] = None
        for dr, dc in _DIRS:
            nr, nc = r + dr, c + dc
            if 0 <= nr < rows and 0 <= nc < cols and grid[nr][nc] is not None:
                dfs(nr, nc, node)
        grid[r][c] = ch
        path.pop()
        if not node:  # leaf with no word left: prune it
            del parent[ch]

    for r in range(rows):
        for c in range(cols):
            if not root:
                return
            dfs(r, c, root)


def find_words(board: List[List[str]], words: List[str]) -> List[str]:
    found = []
    _search(board, words, lambda w, _path: found.append(w))
    return sorted(found)


def find_words_with_paths(board: List[List[str]], words: List[str]) -> Dict[str, List[List[int]]]:
    found = {}
    _search(board, words, found.__setitem__)
    return found
