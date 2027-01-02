# Observability metrics for LLM calls, stored as per-model event lists.
# L1: nearest-rank percentile (sort a copy, rank = max(1, ceil(p/100 * n))); latency stats ignore
#     failed calls; events are validated on record.
# L2: TTFT = firstTokenMs - startMs over streaming calls; tokens/sec is a ratio of sums
#     (total tokens / total decode seconds), never a mean of per-call rates.
# L3: error rate over calls that ended in (now - window, now]; burn rate = error rate / (1 - slo);
#     a multi-window alert fires only when both the long and the short window burn past the threshold.


def percentile(values: List[float], p: float) -> float:
    """Nearest rank: the smallest value with at least p% of values at or below it."""
    if not 0 <= p <= 100:
        raise ValueError('p must be between 0 and 100')
    if not values:
        raise ValueError('no values')
    ordered = sorted(values)
    rank = max(1, math.ceil(p / 100 * len(ordered)))
    return ordered[rank - 1]


class MetricsAggregator:
    def __init__(self):
        self._by_model = defaultdict(list)

    def record(self, e: dict) -> None:
        start, end = e['startMs'], e['endMs']
        first, tokens = e.get('firstTokenMs'), e.get('outputTokens')
        if end < start:
            raise ValueError('endMs is before startMs')
        if first is not None and not start <= first <= end:
            raise ValueError('firstTokenMs must be between startMs and endMs')
        if tokens is not None and (tokens != int(tokens) or tokens < 0):
            raise ValueError('outputTokens must be a non-negative integer')
        self._by_model[e['model']].append(dict(e))

    def models(self) -> List[str]:
        return sorted(self._by_model)

    def _ok(self, model: str) -> List[dict]:
        return [e for e in self._by_model.get(model, []) if not e.get('error')]

    @staticmethod
    def _percentile_or_none(values: List[float], p: float) -> Optional[float]:
        if not values:
            percentile([0], p)  # still validate p
            return None
        return percentile(values, p)

    # ---------- L1 ----------

    def latency_percentile(self, model: str, p: float) -> Optional[float]:
        return self._percentile_or_none([e['endMs'] - e['startMs'] for e in self._ok(model)], p)

    def summary(self, model: str) -> Optional[dict]:
        values = [e['endMs'] - e['startMs'] for e in self._ok(model)]
        if not values:
            return None
        return {
            'count': len(values),
            'p50': percentile(values, 50),
            'p95': percentile(values, 95),
            'p99': percentile(values, 99),
        }

    # ---------- L2 ----------

    def ttft_percentile(self, model: str, p: float) -> Optional[float]:
        values = [e['firstTokenMs'] - e['startMs'] for e in self._ok(model) if e.get('firstTokenMs') is not None]
        return self._percentile_or_none(values, p)

    def tokens_per_second(self, model: str) -> Optional[float]:
        """Total tokens / total decode seconds: a ratio of sums, not a mean of ratios."""
        tokens = ms = 0
        for e in self._ok(model):
            if e.get('firstTokenMs') is None or e.get('outputTokens') is None:
                continue
            decode = e['endMs'] - e['firstTokenMs']
            if decode > 0:
                tokens += e['outputTokens']
                ms += decode
        return None if ms == 0 else tokens / (ms / 1000)

    # ---------- L3 ----------

    def error_rate(self, model: str, window_ms: float, now_ms: float) -> float:
        in_window = [e for e in self._by_model.get(model, []) if now_ms - window_ms < e['endMs'] <= now_ms]
        if not in_window:
            return 0
        return sum(1 for e in in_window if e.get('error')) / len(in_window)

    def burn_rate(self, model: str, window_ms: float, now_ms: float, slo: float) -> float:
        """How fast the error budget is being spent: 1 means exactly on budget."""
        if not 0 < slo < 1:
            raise ValueError('slo must be between 0 and 1')
        return self.error_rate(model, window_ms, now_ms) / (1 - slo)

    def check_alert(self, model: str, now_ms: float, cfg: dict) -> dict:
        """Multi-window alert: both the long and the short window must burn fast."""
        if cfg['shortWindowMs'] >= cfg['longWindowMs']:
            raise ValueError('shortWindowMs must be less than longWindowMs')
        long_burn = self.burn_rate(model, cfg['longWindowMs'], now_ms, cfg['slo'])
        short_burn = self.burn_rate(model, cfg['shortWindowMs'], now_ms, cfg['slo'])
        threshold = cfg['burnThreshold']
        return {
            'firing': long_burn >= threshold and short_burn >= threshold,
            'longBurn': long_burn,
            'shortBurn': short_burn,
        }
