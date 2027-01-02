# L1/L2: topological order on the "steps up" DAG with Kahn's algorithm, starting
#        from peaks (no larger neighbour) and working downhill. Iterative, so a
#        250,000-cell path needs no recursion. O(m * n) time and space.
# L3: the same lengths, then from the best start follow any larger neighbour
#     whose length is exactly one less, O(m * n).


def _neighbours(i, m, n):
    r, c = divmod(i, n)
    if r > 0:
        yield i - n
    if r + 1 < m:
        yield i + n
    if c > 0:
        yield i - 1
    if c + 1 < n:
        yield i + 1


def _longest_from(matrix):
    """length[i] = longest strictly increasing path starting at flat cell i."""
    m = len(matrix)
    n = len(matrix[0]) if m else 0
    val = [v for row in matrix for v in row]
    length = [0] * (m * n)
    # larger[i] = number of strictly larger neighbours still unprocessed.
    larger = [0] * (m * n)
    queue = []
    for i, v in enumerate(val):
        k = sum(1 for j in _neighbours(i, m, n) if val[j] > v)
        larger[i] = k
        if k == 0:
            length[i] = 1
            queue.append(i)

    # A cell's length is final once all its larger neighbours are done.
    for i in queue:  # the list grows while we iterate: a FIFO queue
        v, step = val[i], length[i] + 1
        for j in _neighbours(i, m, n):
            if val[j] < v:
                if step > length[j]:
                    length[j] = step
                larger[j] -= 1
                if larger[j] == 0:
                    queue.append(j)
    return length, m, n, val


def longest_increasing_path(matrix: List[List[int]]) -> int:
    length = _longest_from(matrix)[0]
    return max(length, default=0)


def longest_increasing_path_cells(matrix: List[List[int]]) -> List[List[int]]:
    length, m, n, val = _longest_from(matrix)
    if not length:
        return []
    i = max(range(len(length)), key=length.__getitem__)
    path = []
    while True:
        path.append(list(divmod(i, n)))
        if length[i] == 1:
            return path
        i = next(j for j in _neighbours(i, m, n) if val[j] > val[i] and length[j] == length[i] - 1)
