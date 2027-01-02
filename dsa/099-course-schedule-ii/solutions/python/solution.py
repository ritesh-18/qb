# Kahn's algorithm: the order courses leave the queue is a valid order.
# L1/L2 find_order: O(V + E); [] if a cycle leaves some course untaken.
# L3 schedule_by_semester: Kahn one whole level at a time; everything available now is one
#    semester (sorted). O(V log V + E).


def _is_int(x) -> bool:
    return not isinstance(x, bool) and isinstance(x, (int, float)) and x == int(x)


def _build_graph(num_courses: int, prerequisites: List[List[float]]):
    if not _is_int(num_courses) or num_courses < 0:
        raise ValueError(f'bad num_courses: {num_courses}')
    num_courses = int(num_courses)
    nxt: List[List[int]] = [[] for _ in range(num_courses)]
    indegree = [0] * num_courses
    for a, b in prerequisites:
        for x in (a, b):
            if not _is_int(x) or not 0 <= x < num_courses:
                raise ValueError(f'course {x} is out of range')
        a, b = int(a), int(b)
        nxt[b].append(a)  # b must come before a
        indegree[a] += 1
    return nxt, indegree


def find_order(num_courses: int, prerequisites: List[List[float]]) -> List[int]:
    nxt, indegree = _build_graph(num_courses, prerequisites)
    order = [i for i, d in enumerate(indegree) if d == 0]
    head = 0
    while head < len(order):  # `order` doubles as the queue
        course = order[head]
        head += 1
        for after in nxt[course]:
            indegree[after] -= 1
            if indegree[after] == 0:
                order.append(after)
    return order if len(order) == len(indegree) else []


def schedule_by_semester(num_courses: int, prerequisites: List[List[int]]) -> List[List[int]]:
    nxt, indegree = _build_graph(num_courses, prerequisites)
    current = [i for i, d in enumerate(indegree) if d == 0]
    semesters: List[List[int]] = []
    taken = 0
    while current:
        current.sort()
        semesters.append(current)
        taken += len(current)
        upcoming = []
        for course in current:
            for after in nxt[course]:
                indegree[after] -= 1
                if indegree[after] == 0:
                    upcoming.append(after)
        current = upcoming
    return semesters if taken == len(indegree) else []
