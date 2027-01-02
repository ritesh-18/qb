# Kahn's algorithm: repeatedly take a course with no remaining prerequisites.
# L1/L2 can_finish: every course gets taken iff there is no cycle. O(V + E), no recursion.
# L3 find_cycle: every course Kahn could not take still has an untaken prerequisite, so walking
#    backwards through those never gets stuck and must revisit a course; the repeated stretch is
#    a cycle. O(V + E).


def _is_int(x) -> bool:
    return not isinstance(x, bool) and isinstance(x, (int, float)) and x == int(x)


def _build_graph(num_courses: int, prerequisites: List[List[int]]):
    if not _is_int(num_courses) or num_courses < 0:
        raise ValueError(f'bad num_courses: {num_courses}')
    num_courses = int(num_courses)
    nxt: List[List[int]] = [[] for _ in range(num_courses)]  # nxt[b] = courses that need b
    prev: List[List[int]] = [[] for _ in range(num_courses)]  # prev[a] = prerequisites of a
    indegree = [0] * num_courses
    for a, b in prerequisites:
        for x in (a, b):
            if not _is_int(x) or not 0 <= x < num_courses:
                raise ValueError(f'course {x} is out of range')
        a, b = int(a), int(b)
        nxt[b].append(a)
        prev[a].append(b)
        indegree[a] += 1
    return nxt, prev, indegree


def _peel(nxt: List[List[int]], indegree: List[int]) -> List[bool]:
    """Kahn's algorithm. Returns taken[i] for every course."""
    indegree = indegree[:]
    taken = [False] * len(indegree)
    queue = deque(i for i, d in enumerate(indegree) if d == 0)
    while queue:
        course = queue.popleft()
        taken[course] = True
        for after in nxt[course]:
            indegree[after] -= 1
            if indegree[after] == 0:
                queue.append(after)
    return taken


def can_finish(num_courses: int, prerequisites: List[List[int]]) -> bool:
    nxt, _, indegree = _build_graph(num_courses, prerequisites)
    return all(_peel(nxt, indegree))


def find_cycle(num_courses: int, prerequisites: List[List[int]]) -> Optional[List[int]]:
    nxt, prev, indegree = _build_graph(num_courses, prerequisites)
    taken = _peel(nxt, indegree)
    if all(taken):
        return None

    x = taken.index(False)
    pos_in_walk: Dict[int, int] = {}
    walk: List[int] = []
    while x not in pos_in_walk:
        pos_in_walk[x] = len(walk)
        walk.append(x)
        x = next(p for p in prev[x] if not taken[p])
    # walk[i + 1] is a prerequisite of walk[i]; reverse to get "each one before the next".
    return walk[pos_in_walk[x]:][::-1]
