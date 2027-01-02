# Approach
# L1: NSW = one graph layer. A shared beam search keeps a min-heap of candidates to explore
#     and a max-heap of the best `ef` results, stopping when the next candidate is farther
#     than the worst result. New nodes link to the M closest found, both ways, and an
#     overfull neighbour keeps only its 2M closest links.
# L2: HNSW adds layers: a node's level is floor(ln(1/(1-rng())) * mL). Insert descends the
#     upper layers with ef=1, then links on each layer from min(level, maxLevel) down to 0.
#     Search descends with ef=1 and beam-searches layer 0.
# L3: brute force gives the ground truth; recall averages the overlap per query; the ef sweep
#     counts distance computations per search; tune_ef picks the smallest ef reaching the target.
# Ties everywhere are broken by insertion order: heaps hold (distance, node) tuples.


def l2sq(a: List[float], b: List[float]) -> float:  # L1
    return sum((x - y) * (x - y) for x, y in zip(a, b))


class _GraphIndex:
    """Shared storage and beam search for NSW and HNSW."""

    def __init__(self, M: int, ef_construction: int):
        if not isinstance(M, int) or M < 2:
            raise ValueError('M must be an integer >= 2')
        if not isinstance(ef_construction, int) or ef_construction < 1:
            raise ValueError('efConstruction must be >= 1')
        self.M = M
        self.efConstruction = ef_construction
        self._ids: List[str] = []
        self._vectors: List[List[float]] = []
        self._links: List[List[List[int]]] = []  # links[node][level] = neighbour nodes
        self._by_id: Dict[str, int] = {}
        self._dim = -1
        self._entry = -1
        self._distance_calls = 0

    @property
    def size(self) -> int:
        return len(self._ids)

    def stats(self) -> dict:
        return {'distanceComputations': self._distance_calls}

    def reset_stats(self) -> None:
        self._distance_calls = 0

    def _dist(self, q: List[float], node: int) -> float:
        self._distance_calls += 1
        return l2sq(q, self._vectors[node])

    def _check(self, v: List[float]) -> None:
        if self._dim != -1 and len(v) != self._dim:
            raise ValueError(f'expected dim {self._dim}, got {len(v)}')

    def _create_node(self, id: str, v: List[float], level: int) -> int:
        if id in self._by_id:
            raise Exception(f'id already exists: {id}')
        if self._dim == -1:
            if not v:
                raise ValueError('vector must not be empty')
            self._dim = len(v)
        self._check(v)
        node = len(self._ids)
        self._ids.append(id)
        self._vectors.append(list(v))
        self._links.append([[] for _ in range(level + 1)])
        self._by_id[id] = node
        return node

    def _layer(self, node: int, level: int) -> List[int]:
        levels = self._links[node]
        return levels[level] if level < len(levels) else []

    def _search_layer(self, q: List[float], entries: List[int], ef: int, level: int) -> List[Tuple[float, int]]:
        """Beam search on one layer: up to `ef` (distance, node) pairs, closest first."""
        visited = set(entries)
        candidates: List[Tuple[float, int]] = []  # min-heap: closest to explore first
        results: List[Tuple[float, int]] = []  # max-heap via negation: worst result on top
        for e in entries:
            d = self._dist(q, e)
            heappush(candidates, (d, e))
            heappush(results, (-d, -e))
            if len(results) > ef:
                heappop(results)
        while candidates:
            d, node = heappop(candidates)
            if len(results) >= ef and d > -results[0][0]:
                break  # every remaining candidate is farther than our worst result
            for n in self._layer(node, level):
                if n in visited:
                    continue
                visited.add(n)
                dn = self._dist(q, n)
                if len(results) < ef or dn < -results[0][0]:
                    heappush(candidates, (dn, n))
                    heappush(results, (-dn, -n))
                    if len(results) > ef:
                        heappop(results)
        return sorted((-d, -n) for d, n in results)

    def _connect(self, node: int, found: List[Tuple[float, int]], level: int, max_degree: int) -> None:
        chosen = [n for _, n in found if n != node][:self.M]
        self._links[node][level] = chosen
        for c in chosen:
            links = self._links[c][level]
            links.append(node)
            if len(links) > max_degree:
                # Keep the neighbour's closest links (pruning is not counted in stats).
                base = self._vectors[c]
                links.sort(key=lambda n: (l2sq(base, self._vectors[n]), n))
                del links[max_degree:]

    def neighbors(self, id: str, level: int = 0) -> List[str]:
        node = self._by_id.get(id)
        if node is None:
            raise Exception(f'unknown id: {id}')
        return [self._ids[n] for n in self._layer(node, level)]

    def _to_neighbors(self, found: List[Tuple[float, int]], k: int) -> List[dict]:
        return [{'id': self._ids[n], 'distance': d} for d, n in found[:k]]


class NSW(_GraphIndex):  # L1
    def __init__(self, opts: dict = None):
        opts = opts or {}
        super().__init__(opts.get('M', 8), opts.get('efConstruction', 32))

    def add(self, id: str, vector: List[float]) -> None:
        node = self._create_node(id, vector, 0)
        if self._entry == -1:
            self._entry = node
            return
        found = self._search_layer(vector, [self._entry], self.efConstruction, 0)
        self._connect(node, found, 0, 2 * self.M)

    def greedy_search(self, query: List[float]) -> Optional[dict]:
        """Move to the closest neighbour until none is closer (may stop at a local minimum)."""
        if self._entry == -1:
            return None
        self._check(query)
        cur, cur_d = self._entry, self._dist(query, self._entry)
        while True:
            nxt, nxt_d = cur, cur_d
            for n in self._links[cur][0]:
                d = self._dist(query, n)
                if d < nxt_d:
                    nxt, nxt_d = n, d
            if nxt == cur:
                return {'id': self._ids[cur], 'distance': cur_d}
            cur, cur_d = nxt, nxt_d

    def search(self, query: List[float], k: int, ef: Optional[int] = None) -> List[dict]:
        if self._entry == -1 or k <= 0:
            return []
        self._check(query)
        ef = max(k, 16) if ef is None else ef
        return self._to_neighbors(self._search_layer(query, [self._entry], max(ef, k), 0), k)


class HNSW(_GraphIndex):  # L2
    def __init__(self, opts: dict):
        super().__init__(opts.get('M', 8), opts.get('efConstruction', 64))
        self._rng = opts['rng']
        self._mL = 1 / math.log(self.M)
        self._top = -1  # highest level in the graph

    @property
    def max_level(self) -> int:
        return self._top

    def level_of(self, id: str) -> int:
        node = self._by_id.get(id)
        if node is None:
            raise Exception(f'unknown id: {id}')
        return len(self._links[node]) - 1

    def _random_level(self) -> int:
        # About 1/M of nodes reach level 1, 1/M^2 level 2, ...
        return min(16, math.floor(math.log(1 / (1 - self._rng())) * self._mL))

    def add(self, id: str, vector: List[float]) -> None:
        if id in self._by_id:
            raise Exception(f'id already exists: {id}')
        self._check(vector)
        level = self._random_level()
        node = self._create_node(id, vector, level)
        if self._entry == -1:
            self._entry, self._top = node, level
            return
        ep = [self._entry]
        for lc in range(self._top, level, -1):  # upper layers: just get closer
            ep = [self._search_layer(vector, ep, 1, lc)[0][1]]
        for lc in range(min(level, self._top), -1, -1):
            found = self._search_layer(vector, ep, self.efConstruction, lc)
            self._connect(node, found, lc, 2 * self.M if lc == 0 else self.M)
            ep = [n for _, n in found]
        if level > self._top:
            self._entry, self._top = node, level

    def search(self, query: List[float], k: int, ef_search: Optional[int] = None) -> List[dict]:
        if self._entry == -1 or k <= 0:
            return []
        self._check(query)
        ef_search = max(k, 16) if ef_search is None else ef_search
        ep = self._entry
        for lc in range(self._top, 0, -1):
            ep = self._search_layer(query, [ep], 1, lc)[0][1]
        return self._to_neighbors(self._search_layer(query, [ep], max(ef_search, k), 0), k)


def brute_force(data: List[dict], query: List[float], k: int) -> List[dict]:  # L3
    scored = sorted(((l2sq(query, d['vector']), i, d['id']) for i, d in enumerate(data)))
    return [{'id': id, 'distance': dist} for dist, _, id in scored[:max(0, k)]]


def recall_at(index: Any, data: List[dict], queries: List[List[float]], k: int, ef: int) -> float:  # L1, L2, L3
    if not queries:
        return 1
    total = 0.0
    for q in queries:
        truth = [n['id'] for n in brute_force(data, q, k)]
        got = {n['id'] for n in index.search(q, k, ef)}
        total += 1 if not truth else sum(t in got for t in truth) / len(truth)
    return total / len(queries)


def sweep_ef(index: 'HNSW', data: List[dict], queries: List[List[float]], k: int, ef_values: List[int]) -> List[dict]:  # L3
    rows = []
    for ef in sorted(ef_values):
        recall = recall_at(index, data, queries, k, ef)
        index.reset_stats()
        for q in queries:
            index.search(q, k, ef)
        avg = index.stats()['distanceComputations'] / len(queries) if queries else 0
        rows.append({'ef': ef, 'recall': recall, 'avgDistanceComputations': avg})
    return rows


def tune_ef(index: 'HNSW', data: List[dict], queries: List[List[float]], k: int, target_recall: float, ef_values: List[int]) -> Optional[dict]:  # L3
    rows = sweep_ef(index, data, queries, k, ef_values)
    return next((r for r in rows if r['recall'] >= target_recall), None)
