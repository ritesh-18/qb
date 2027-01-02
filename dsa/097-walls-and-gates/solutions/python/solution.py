# Multi-source BFS from every gate at once; each room's first visit is at its shortest distance.
# L1/L2 walls_and_gates: writes the distances into `rooms` in place. O(rows * cols).
# L3 nearest_gate: same BFS, also tracking which gate each room came from. Ties go to the gate
#    with the smallest (row, col): when a room is reached again at the same distance, keep the
#    smaller source. Rooms at distance d+1 are only expanded after all rooms at distance d, so
#    the source is final before it spreads further.

INF = 2147483647
WALL = -1
GATE = 0


def _bfs(rooms: List[List[int]]) -> Tuple[List[List[int]], List[List[Optional[Tuple[int, int]]]]]:
    rows = len(rooms)
    cols = len(rooms[0]) if rows else 0
    dist = [[WALL if v == WALL else INF for v in row] for row in rooms]
    src: List[List[Optional[Tuple[int, int]]]] = [[None] * cols for _ in range(rows)]
    queue = deque()
    for r in range(rows):
        for c in range(cols):
            if rooms[r][c] == GATE:
                dist[r][c] = 0
                src[r][c] = (r, c)
                queue.append((r, c))

    while queue:
        r, c = queue.popleft()
        nxt = dist[r][c] + 1
        for nr, nc in ((r - 1, c), (r + 1, c), (r, c - 1), (r, c + 1)):
            if not (0 <= nr < rows and 0 <= nc < cols):
                continue
            if dist[nr][nc] == INF:
                dist[nr][nc] = nxt
                src[nr][nc] = src[r][c]
                queue.append((nr, nc))
            elif dist[nr][nc] == nxt and src[r][c] < src[nr][nc]:
                src[nr][nc] = src[r][c]  # same distance, earlier gate
    return dist, src


def walls_and_gates(rooms: List[List[int]]) -> None:
    dist, _ = _bfs(rooms)
    for r, row in enumerate(dist):
        rooms[r][:] = row


def nearest_gate(rooms: List[List[int]]) -> dict:
    """Returns NearestGate = {'distance': List[List[int]], 'gate': List[List[Optional[List[int]]]]}
    """
    dist, src = _bfs(rooms)
    gate = [[list(s) if s is not None else None for s in row] for row in src]
    return {'distance': dist, 'gate': gate}
