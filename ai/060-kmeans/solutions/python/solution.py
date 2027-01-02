# L1: random init draws floor(rng() * n) until k distinct indices; Lloyd's algorithm
#     alternates nearest-centroid assignment (ties to the lower index) and mean updates,
#     an empty cluster keeping its previous centroid.
# L2: k-means++ picks each next centre with probability proportional to D^2 (never a point
#     with D^2 = 0); tol stops when no centroid moves further; nInit keeps the lowest inertia.
# L3: silhouette (b - a) / max(a, b) averaged over points (singletons score 0); elbow picks
#     the k farthest from the first-to-last chord with both axes scaled to [0, 1].


def _sq_dist(a, b):
    return sum((x - y) ** 2 for x, y in zip(a, b))


def _check_points(points):
    if not points:
        raise ValueError("no points")
    d = len(points[0])
    if d == 0 or any(len(p) != d for p in points):
        raise ValueError("points must share a non-zero dimension")


def _check_k(points, k):
    _check_points(points)
    if k != int(k) or not 1 <= k <= len(points):
        raise ValueError("k must be an integer in [1, %d]" % len(points))


def _nearest(p, centroids):
    """(index, squared distance) of the nearest centroid; ties go to the lower index."""
    best, best_d = 0, math.inf
    for j, c in enumerate(centroids):
        d = _sq_dist(p, c)
        if d < best_d:
            best, best_d = j, d
    return best, best_d


def init_random(points, k, rng):
    _check_k(points, k)
    chosen = []
    seen = set()
    while len(chosen) < k:
        i = int(math.floor(rng() * len(points)))
        if i in seen:
            continue  # draw again until we have k distinct indices
        seen.add(i)
        chosen.append(i)
    return chosen


def _lloyd(points, init, max_iter, tol):
    d = len(points[0])
    centroids = [list(c) for c in init]
    iterations = 0
    converged = False
    for it in range(1, max_iter + 1):
        iterations = it
        labels = [_nearest(p, centroids)[0] for p in points]
        sums = [[0.0] * d for _ in centroids]
        counts = [0] * len(centroids)
        for p, j in zip(points, labels):
            counts[j] += 1
            for t in range(d):
                sums[j][t] += p[t]
        # An empty cluster keeps its previous centroid instead of becoming NaN.
        nxt = [list(c) if counts[j] == 0 else [s / counts[j] for s in sums[j]]
               for j, c in enumerate(centroids)]
        shift = max(math.sqrt(_sq_dist(a, b)) for a, b in zip(nxt, centroids))
        centroids = nxt
        if shift <= tol:
            converged = True
            break

    labels = []
    inertia = 0.0
    for p in points:
        j, dist = _nearest(p, centroids)
        labels.append(j)
        inertia += dist
    return {"centroids": centroids, "labels": labels, "inertia": inertia,
            "iterations": iterations, "converged": converged}


def kmeans(points, k, opts):
    _check_k(points, k)
    rng = opts["rng"]
    init = opts.get("init", "random")
    max_iter = opts.get("maxIter", 100)
    tol = opts.get("tol", 0)
    n_init = opts.get("nInit", 1)
    if max_iter != int(max_iter) or max_iter < 1:
        raise ValueError("maxIter must be an integer >= 1")
    if n_init != int(n_init) or n_init < 1:
        raise ValueError("nInit must be an integer >= 1")

    best = None
    for _ in range(int(n_init)):
        idx = init_plus_plus(points, k, rng) if init == "kmeans++" else init_random(points, k, rng)
        result = _lloyd(points, [points[i] for i in idx], int(max_iter), tol)
        if best is None or result["inertia"] < best["inertia"]:
            best = result
    return best


def init_plus_plus(points, k, rng):
    _check_k(points, k)
    chosen = [int(math.floor(rng() * len(points)))]
    d2 = [_sq_dist(p, points[chosen[0]]) for p in points]
    while len(chosen) < k:
        total = sum(d2)
        if total == 0:
            raise ValueError("fewer distinct points than k")
        # Pick a point with probability proportional to its squared distance to the nearest centre.
        r = rng() * total
        cum = 0.0
        pick = -1
        for i, dist in enumerate(d2):
            if dist == 0:
                continue
            pick = i
            cum += dist
            if r < cum:
                break
        chosen.append(pick)
        d2 = [min(dist, _sq_dist(p, points[pick])) for p, dist in zip(points, d2)]
    return chosen


def silhouette_score(points, labels):
    _check_points(points)
    if len(labels) != len(points):
        raise ValueError("labels and points differ in length")
    clusters = defaultdict(list)
    for i, label in enumerate(labels):
        clusters[label].append(i)
    if not 2 <= len(clusters) <= len(points) - 1:
        raise ValueError("silhouette needs between 2 and n - 1 clusters")

    def dist(i, j):
        return math.sqrt(_sq_dist(points[i], points[j]))

    total = 0.0
    for i, label in enumerate(labels):
        own = clusters[label]
        if len(own) == 1:
            continue  # a singleton's silhouette is defined as 0
        a = sum(dist(i, j) for j in own if j != i) / (len(own) - 1)
        b = min(sum(dist(i, j) for j in members) / len(members)
                for other, members in clusters.items() if other != label)
        m = max(a, b)
        total += 0 if m == 0 else (b - a) / m
    return total / len(points)


def elbow_curve(points, ks, opts):
    return [{"k": k, "inertia": kmeans(points, k, opts)["inertia"]} for k in ks]


def choose_elbow(curve):
    """The k farthest from the chord joining the first and last points (axes scaled to [0, 1])."""
    if len(curve) < 3:
        raise ValueError("need at least 3 points to find an elbow")
    ks = [p["k"] for p in curve]
    inertias = [p["inertia"] for p in curve]
    k_min, k_max = min(ks), max(ks)
    i_min, i_max = min(inertias), max(inertias)
    if k_max == k_min:
        raise ValueError("k values must differ")

    def x(k):
        return (k - k_min) / (k_max - k_min)

    def y(v):
        return 0 if i_max == i_min else (v - i_min) / (i_max - i_min)

    x1, y1 = x(curve[0]["k"]), y(curve[0]["inertia"])
    x2, y2 = x(curve[-1]["k"]), y(curve[-1]["inertia"])
    best, best_d = curve[0]["k"], -1
    for p in curve:
        d = abs((x2 - x1) * (y1 - y(p["inertia"])) - (x1 - x(p["k"])) * (y2 - y1))  # ∝ distance to the chord
        if d > best_d + 1e-12:
            best, best_d = p["k"], d
    return best
