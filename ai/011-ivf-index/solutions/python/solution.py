# Approach
# L1: Lloyd's k-means. Seed with a partial Fisher-Yates shuffle driven by the injected rng,
#     then alternate update (means) and re-assign until nothing changes or max_iter.
#     An empty cluster takes the vector farthest from its own centroid (each used once).
# L2: IVF: train k-means with k = nlist, file every vector under its nearest centroid, and
#     search only the nprobe closest lists. Insertion sequence numbers break distance ties.
# L3: evaluate sweeps nprobe against brute force. Drift = mean squared distance of vectors
#     added since training / the training baseline (inertia / n); rebuild retrains on all.


def l2sq(a: List[float], b: List[float]) -> float:  # L1
    return sum((x - y) * (x - y) for x, y in zip(a, b))


def nearest(v: List[float], centroids: List[List[float]]) -> int:  # L1
    best, best_d = 0, math.inf
    for i, c in enumerate(centroids):
        d = l2sq(v, c)
        if d < best_d:  # strict <: ties go to the lower index
            best, best_d = i, d
    return best


def _update(vectors, assignments, old, k: int, dim: int) -> List[List[float]]:
    """New centroid = mean of its points. An empty cluster takes the farthest unused point."""
    sums = [[0.0] * dim for _ in range(k)]
    counts = [0] * k
    for v, c in zip(vectors, assignments):
        counts[c] += 1
        s = sums[c]
        for d in range(dim):
            s[d] += v[d]
    new = [[x / counts[c] for x in s] if counts[c] else list(old[c]) for c, s in enumerate(sums)]
    used: Set[int] = set()
    for c in range(k):
        if counts[c]:
            continue
        far, far_d = -1, -1.0
        for i, v in enumerate(vectors):
            if i in used:
                continue
            d = l2sq(v, new[assignments[i]])
            if d > far_d:
                far, far_d = i, d
        if far >= 0:
            used.add(far)
            new[c] = list(vectors[far])
    return new


def k_means(vectors: List[List[float]], k: int, opts: dict) -> dict:  # L1
    n = len(vectors)
    if n == 0:
        raise ValueError('need at least one vector')
    if not isinstance(k, int) or not 1 <= k <= n:
        raise ValueError(f'k must be an integer in [1, {n}]')
    dim = len(vectors[0])
    if any(len(v) != dim for v in vectors):
        raise ValueError('all vectors must have the same dimension')
    rng = opts['rng']
    max_iter = opts.get('maxIter')
    max_iter = 50 if max_iter is None else max_iter

    idx = list(range(n))
    for i in range(k):  # partial Fisher-Yates: k distinct starting points
        j = i + math.floor(rng() * (n - i))
        idx[i], idx[j] = idx[j], idx[i]
    centroids = [list(vectors[i]) for i in idx[:k]]
    assignments = [nearest(v, centroids) for v in vectors]
    iterations = 0
    for it in range(1, max_iter + 1):
        centroids = _update(vectors, assignments, centroids, k, dim)
        nxt = [nearest(v, centroids) for v in vectors]
        iterations = it
        changed = nxt != assignments
        assignments = nxt
        if not changed:
            break
    inertia = sum(l2sq(v, centroids[a]) for v, a in zip(vectors, assignments))
    return {'centroids': centroids, 'assignments': assignments, 'iterations': iterations, 'inertia': inertia}


class IVFIndex:  # L2, L3
    def __init__(self, opts: dict):
        nlist = opts.get('nlist')
        if not isinstance(nlist, int) or isinstance(nlist, bool) or nlist < 1:
            raise ValueError('nlist must be a positive integer')
        self.nlist = nlist
        self._rng = opts['rng']
        max_iter = opts.get('maxIter')
        self._max_iter = 50 if max_iter is None else max_iter
        self._centroids: List[List[float]] = []
        self._lists: List[List[Tuple[int, str, List[float]]]] = []  # (seq, id, vector)
        self._ids: Set[str] = set()
        self._dim = -1
        self._seq = 0
        self._scanned = 0
        self._baseline = 0.0
        self._added_sum = 0.0
        self._added_count = 0

    @property
    def trained(self) -> bool:
        return bool(self._centroids)

    @property
    def size(self) -> int:
        return len(self._ids)

    def _all_entries(self) -> List[Tuple[int, str, List[float]]]:
        return sorted((e for lst in self._lists for e in lst), key=lambda e: e[0])

    def train(self, vectors: List[List[float]]) -> None:
        if len(vectors) < self.nlist:
            raise ValueError(f'need at least {self.nlist} training vectors')
        res = k_means(vectors, self.nlist, {'rng': self._rng, 'maxIter': self._max_iter})
        self._centroids = res['centroids']
        self._dim = len(self._centroids[0])
        self._baseline = res['inertia'] / len(vectors)
        self._added_sum, self._added_count = 0.0, 0
        entries = self._all_entries()  # re-file anything already stored
        self._lists = [[] for _ in self._centroids]
        for e in entries:
            self._lists[nearest(e[2], self._centroids)].append(e)

    def add(self, id: str, vector: List[float]) -> None:
        if not self.trained:
            raise Exception('index must be trained before add')
        if id in self._ids:
            raise Exception(f'id already exists: {id}')
        if len(vector) != self._dim:
            raise ValueError(f'expected dim {self._dim}, got {len(vector)}')
        c = nearest(vector, self._centroids)
        self._lists[c].append((self._seq, id, list(vector)))
        self._seq += 1
        self._ids.add(id)
        self._added_sum += l2sq(vector, self._centroids[c])
        self._added_count += 1

    def search(self, query: List[float], k: int, nprobe: int = 1) -> List[dict]:
        if not self.trained:
            raise Exception('index must be trained before search')
        if len(query) != self._dim:
            raise ValueError(f'expected dim {self._dim}, got {len(query)}')
        if not isinstance(nprobe, int) or nprobe < 1:
            raise ValueError('nprobe must be a positive integer')
        if k <= 0:
            return []
        probe = sorted(range(len(self._centroids)), key=lambda i: (l2sq(query, self._centroids[i]), i))
        hits = []
        for i in probe[:nprobe]:
            for seq, id, vec in self._lists[i]:
                self._scanned += 1
                hits.append((l2sq(query, vec), seq, id))
        hits.sort()
        return [{'id': id, 'distance': d} for d, _, id in hits[:k]]

    def list_sizes(self) -> List[int]:
        return [len(lst) for lst in self._lists]

    def stats(self) -> dict:
        return {'scanned': self._scanned}

    def reset_stats(self) -> None:
        self._scanned = 0

    def drift_ratio(self) -> float:
        if self._added_count == 0:
            return 1
        mean = self._added_sum / self._added_count
        if self._baseline == 0:
            return 1 if mean == 0 else math.inf
        return mean / self._baseline

    def needs_rebuild(self, threshold: float = 1.5) -> bool:
        return self.drift_ratio() > threshold

    def rebuild(self) -> None:
        self.train([e[2] for e in self._all_entries()])


def brute_force(data: List[dict], query: List[float], k: int) -> List[dict]:  # L2, L3
    scored = sorted((l2sq(query, d['vector']), i, d['id']) for i, d in enumerate(data))
    return [{'id': id, 'distance': dist} for dist, _, id in scored[:max(0, k)]]


def evaluate(index: 'IVFIndex', data: List[dict], queries: List[List[float]], k: int, nprobe_values: List[int]) -> List[dict]:  # L3
    truth = [[n['id'] for n in brute_force(data, q, k)] for q in queries]
    rows = []
    for nprobe in sorted(nprobe_values):
        index.reset_stats()
        total = 0.0
        for q, t in zip(queries, truth):
            got = {n['id'] for n in index.search(q, k, nprobe)}
            total += 1 if not t else sum(x in got for x in t) / len(t)
        n = len(queries)
        rows.append({'nprobe': nprobe, 'recall': total / n if n else 1,
                     'avgScanned': index.stats()['scanned'] / n if n else 0})
    return rows
