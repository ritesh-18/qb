# A/B testing prompts with deterministic, storage-free assignment.
# L1: hash "experimentId:userId" with 32-bit FNV-1a into 10,000 buckets and walk the cumulative
#     weights; salting with the experiment id keeps experiments independent.
# L2: exposures are a user -> variant dict (first exposure wins), conversions a set of users
#     (a user converts at most once); results count both per variant in declaration order.
# L3: two-sided two-proportion z-test with a pooled standard error; the normal CDF uses the
#     Abramowitz-Stegun erf approximation. analyze() compares each treatment to the control.

BUCKETS = 10_000


def fnv1a(s: str) -> int:
    """32-bit FNV-1a over UTF-16 code units (as JavaScript strings are), so hashes match across languages."""
    h = 0x811C9DC5
    data = s.encode('utf-16-le')
    for i in range(0, len(data), 2):
        h ^= data[i] | (data[i + 1] << 8)
        h = (h * 0x01000193) & 0xFFFFFFFF
    return h


def normal_cdf(x: float) -> float:
    """Standard normal CDF via the Abramowitz-Stegun erf approximation (error < 1.5e-7)."""
    z = abs(x) / math.sqrt(2)
    t = 1 / (1 + 0.3275911 * z)
    poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))))
    erf = 1 - poly * math.exp(-z * z)
    return (1 + erf) / 2 if x >= 0 else (1 - erf) / 2


def two_proportion_ztest(c1: int, n1: int, c2: int, n2: int, alpha: float = 0.05) -> dict:
    """Two-sided two-proportion z-test with a pooled standard error."""
    if n1 <= 0 or n2 <= 0:
        raise ValueError('both groups need at least one exposure')
    if c1 < 0 or c2 < 0 or c1 > n1 or c2 > n2:
        raise ValueError('conversions must be between 0 and exposures')
    p1, p2 = c1 / n1, c2 / n2
    pooled = (c1 + c2) / (n1 + n2)
    se = math.sqrt(pooled * (1 - pooled) * (1 / n1 + 1 / n2))
    if p1 == 0:
        lift = 0 if p2 == 0 else math.inf
    else:
        lift = (p2 - p1) / p1
    if se == 0:  # both 0% or both 100%
        return {'z': 0, 'pValue': 1, 'significant': False, 'lift': lift}
    z = (p2 - p1) / se
    p_value = min(1, 2 * (1 - normal_cdf(abs(z))))
    return {'z': z, 'pValue': p_value, 'significant': p_value < alpha, 'lift': lift}


class Experiment:
    def __init__(self, id: str, variants: List[dict]):
        if len(variants) < 2:
            raise ValueError('an experiment needs at least two variants')
        names = set()
        for v in variants:
            if not 0 < v['weight'] < math.inf:
                raise ValueError(f"bad weight for {v['name']}")
            if v['name'] in names:
                raise RuntimeError(f"duplicate variant {v['name']}")
            names.add(v['name'])
        self.id = id
        self._variants = [dict(v) for v in variants]
        self._total = sum(v['weight'] for v in variants)
        self._exposed = {}  # user -> variant
        self._converted = set()

    def assign(self, user_id: str) -> str:
        """Same user + same experiment id always gives the same variant. No storage needed."""
        bucket = fnv1a(f'{self.id}:{user_id}') % BUCKETS
        point = bucket / BUCKETS * self._total
        cum = 0
        for v in self._variants:
            cum += v['weight']
            if point < cum:
                return v['name']
        return self._variants[-1]['name']

    # ---------- L2 ----------

    def record_exposure(self, user_id: str) -> str:
        if user_id not in self._exposed:
            self._exposed[user_id] = self.assign(user_id)
        return self._exposed[user_id]

    def record_outcome(self, user_id: str, success: bool) -> None:
        if user_id not in self._exposed:
            raise LookupError(f'user {user_id} was not exposed')
        if success:
            self._converted.add(user_id)  # a user converts at most once

    def results(self) -> List[dict]:
        stats = {v['name']: [0, 0] for v in self._variants}  # [exposures, conversions]
        for user, variant in self._exposed.items():
            stats[variant][0] += 1
            stats[variant][1] += user in self._converted
        return [
            {'variant': name, 'exposures': n, 'conversions': c, 'rate': c / n if n else 0}
            for name, (n, c) in stats.items()
        ]

    # ---------- L3 ----------

    def analyze(self, control: str, alpha: float = 0.05) -> List[dict]:
        res = self.results()
        base = next((r for r in res if r['variant'] == control), None)
        if base is None:
            raise LookupError(f'unknown variant {control}')
        return [
            {'variant': r['variant'],
             **two_proportion_ztest(base['conversions'], base['exposures'], r['conversions'], r['exposures'], alpha)}
            for r in res if r['variant'] != control
        ]
