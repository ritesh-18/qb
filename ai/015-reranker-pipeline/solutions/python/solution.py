# Approach
# L1: await the scorer once, attach scores, and sort by score descending (Python's sort is
#     stable, so ties keep input order). Validate topN and the returned length.
# L2: split the texts into batches of max_batch and run them with a pool of `concurrency`
#     worker coroutines that pull from a shared index; a failure stops new batches.
# L3: cache scores by (query, text), dedupe texts per request, store each batch as it lands.
#     rerank_with_fallback races the work against a timeout and falls back to the original
#     order (score None) on timeout or error.
import asyncio


def _is_pos_int(n) -> bool:
    return isinstance(n, int) and not isinstance(n, bool) and n >= 1


class Reranker:
    def __init__(self, scorer: Callable[[str, List[str]], Awaitable[List[float]]], opts: dict = None):
        opts = opts or {}
        self._scorer = scorer
        self._max_batch = opts.get("maxBatch", 32)
        self._concurrency = opts.get("concurrency", 4)
        self._timeout_ms = opts.get("timeoutMs")
        if not _is_pos_int(self._max_batch):
            raise ValueError("maxBatch must be a positive integer")
        if not _is_pos_int(self._concurrency):
            raise ValueError("concurrency must be a positive integer")
        if self._timeout_ms is not None and not self._timeout_ms > 0:
            raise ValueError("timeoutMs must be > 0")
        self._cache: Dict[Tuple[str, str], float] = {}
        self._hits = 0
        self._misses = 0

    @staticmethod
    def _check_top_n(top_n) -> None:
        if top_n is not None and not _is_pos_int(top_n):
            raise ValueError("topN must be a positive integer")

    async def rerank(self, query: str, candidates: List[dict], top_n: int = None) -> List[dict]:
        self._check_top_n(top_n)
        if not candidates:
            return []
        scores = await self._score_all(query, candidates)
        ranked = [dict(c, score=s) for c, s in zip(candidates, scores)]
        ranked.sort(key=lambda r: -r["score"])  # stable: ties keep input order
        return ranked if top_n is None else ranked[:top_n]

    async def rerank_with_fallback(self, query: str, candidates: List[dict], top_n: int = None) -> dict:
        self._check_top_n(top_n)

        def fallback(reason: str) -> dict:
            end = len(candidates) if top_n is None else top_n
            return {"items": [dict(c, score=None) for c in candidates[:end]],
                    "fallback": True, "reason": reason}

        timeout = None if self._timeout_ms is None else self._timeout_ms / 1000
        try:
            items = await asyncio.wait_for(self.rerank(query, candidates, top_n), timeout)
        except asyncio.TimeoutError:
            return fallback("timeout")
        except Exception:
            return fallback("error")
        return {"items": items, "fallback": False}

    def cache_stats(self) -> dict:
        return {"hits": self._hits, "misses": self._misses}

    async def _score_all(self, query: str, candidates: List[dict]) -> List[float]:
        todo: List[str] = []
        for text in dict.fromkeys(c["text"] for c in candidates):  # unique texts, in order
            if (query, text) in self._cache:
                self._hits += 1
            else:
                self._misses += 1
                todo.append(text)

        batches = [todo[i:i + self._max_batch] for i in range(0, len(todo), self._max_batch)]
        state = {"next": 0, "failed": False}

        async def worker() -> None:
            while not state["failed"] and state["next"] < len(batches):
                batch = batches[state["next"]]
                state["next"] += 1
                try:
                    scores = await self._scorer(query, batch)
                    if len(scores) != len(batch):
                        raise Exception(
                            f"scorer returned {len(scores)} scores for {len(batch)} texts (length mismatch)")
                    for text, s in zip(batch, scores):  # cache as each batch lands
                        self._cache[(query, text)] = s
                except BaseException:
                    state["failed"] = True  # stop starting new batches
                    raise

        workers = [asyncio.ensure_future(worker()) for _ in range(min(self._concurrency, len(batches)))]
        try:
            await asyncio.gather(*workers)
        finally:
            for w in workers:
                w.cancel()
        return [self._cache[(query, c["text"])] for c in candidates]
