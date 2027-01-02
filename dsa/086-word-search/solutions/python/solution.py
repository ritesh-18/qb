# Backtracking DFS over the grid with an explicit stack (long words stay safe from recursion limits).
# Cheap rejection first: the board must hold enough of every letter the word needs.
# L1/L2 exist: also start from the rarer end of the word. Worst case O(R*C * 3^L).
# L3 find_path: neighbours tried in (row, col) order, so the first path found is the
# lexicographically smallest; returns it as [[r, c], ...] or None.

# Up, left, right, down: sorted by (row, col).
_DIRS = ((-1, 0), (0, -1), (0, 1), (1, 0))


def _can_spell(board: List[List[str]], word: str, counts: Counter) -> bool:
    cells = len(board) * (len(board[0]) if board else 0)
    if len(word) > cells:
        return False
    return all(counts[ch] >= need for ch, need in Counter(word).items())


def _search(board: List[List[str]], word: str) -> Optional[List[List[int]]]:
    rows = len(board)
    cols = len(board[0]) if rows else 0
    last = len(word) - 1
    visited = [[False] * cols for _ in range(rows)]

    for r0 in range(rows):
        for c0 in range(cols):
            if board[r0][c0] != word[0]:
                continue
            # path[i] is the cell matching word[i]; stack[i] is the next direction to try from it.
            path = [(r0, c0)]
            dirs = [0]
            visited[r0][c0] = True
            while path:
                if len(path) - 1 == last:
                    return [[r, c] for r, c in path]
                r, c = path[-1]
                d = dirs[-1]
                if d == 4:  # every neighbour tried: backtrack
                    visited[r][c] = False
                    path.pop()
                    dirs.pop()
                    continue
                dirs[-1] = d + 1
                nr, nc = r + _DIRS[d][0], c + _DIRS[d][1]
                if 0 <= nr < rows and 0 <= nc < cols and not visited[nr][nc] \
                        and board[nr][nc] == word[len(path)]:
                    visited[nr][nc] = True
                    path.append((nr, nc))
                    dirs.append(0)
    return None


def exist(board: List[List[str]], word: str) -> bool:
    if not word:
        return True
    counts = Counter(ch for row in board for ch in row)
    if not _can_spell(board, word, counts):
        return False
    # Start from the rarer end: fewer starting cells means far fewer doomed searches.
    if counts[word[-1]] < counts[word[0]]:
        word = word[::-1]
    return _search(board, word) is not None


def find_path(board: List[List[str]], word: str) -> Optional[List[List[int]]]:
    if not word:
        return []
    counts = Counter(ch for row in board for ch in row)
    if not _can_spell(board, word, counts):
        return None
    # No reversal here: it would change which path is lexicographically smallest.
    return _search(board, word)
