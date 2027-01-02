# Approach
# L1: build the prompt from the last max_history turns, await the LLM, strip one pair of
#     surrounding quotes; any LLM failure or empty reply falls back to the trimmed question.
# L2: parse the LLM's list (one leading marker per line), dedupe on a normalised key with the
#     original question first, then run every search concurrently with asyncio.gather
#     (return_exceptions=True) and merge by id keeping the max score.
# L3: HyDE: embed the question and ask for a hypothetical passage concurrently, embed the passage
#     if there is one, vector-search each vector and merge the same way.
import asyncio


def build_rewrite_prompt(history: List[dict], question: str, max_history: int = 6) -> str:
    turns = [f"{t['role']}: {t['content']}" for t in history[-max_history:]]
    return "\n".join([
        "Rewrite the follow-up question as a standalone search query. "
        "Use the conversation for context. Reply with the query only.",
        "",
        "Conversation:",
        *turns,
        "",
        f"Follow-up: {question}",
        "Standalone query:",
    ])


def build_expand_prompt(question: str, n: int) -> str:
    return f"Write {n} different search queries for the question below, one per line.\n\nQuestion: {question}"


def build_hyde_prompt(question: str) -> str:
    return f"Write a short passage that answers the question.\n\nQuestion: {question}\nPassage:"


def _strip_quotes(s: str) -> str:
    t = s.strip()
    m = re.fullmatch(r"([\"'])(.*)\1", t, re.S)
    return (m.group(2) if m else t).strip()


def parse_query_list(text: str) -> List[str]:
    out = []
    for line in re.split(r"\r?\n", text):
        q = _strip_quotes(re.sub(r"^\s*(?:[0-9]+[.)]|[-*•])\s*", "", line, count=1))
        if q:
            out.append(q)
    return out


def _normalise(q: str) -> str:
    return re.sub(r"\s+", " ", q.lower()).strip()


def _merge_max(lists: List[List[dict]], k: int) -> List[dict]:
    best: Dict[str, float] = {}
    for lst in lists:
        for r in lst:
            best[r["id"]] = max(best.get(r["id"], -math.inf), r["score"])
    merged = sorted(({"id": i, "score": s} for i, s in best.items()), key=lambda r: (-r["score"], r["id"]))
    return merged[:k]


def _check_question(question: str) -> str:
    q = question.strip()
    if not q:
        raise Exception("question must not be empty")
    return q


class QueryRewriter:
    def __init__(self, opts: dict):
        self._llm = opts["llm"]
        self._max_history = opts.get("maxHistory", 6)
        self._search = opts.get("search")
        self._embed = opts.get("embed")
        self._vector_search = opts.get("vectorSearch")
        if not isinstance(self._max_history, int) or isinstance(self._max_history, bool) or self._max_history < 1:
            raise ValueError("maxHistory must be >= 1")

    async def rewrite(self, history: List[dict], question: str) -> str:
        q = _check_question(question)
        if not history:
            return q  # nothing to resolve: save the call
        try:
            out = _strip_quotes(await self._llm(build_rewrite_prompt(history, q, self._max_history)))
        except Exception:
            return q  # a failed rewrite should degrade search quality, not break it
        return out or q

    async def expand(self, question: str, n: int) -> List[str]:
        q = _check_question(question)
        if not isinstance(n, int) or isinstance(n, bool) or n < 1:
            raise ValueError("n must be a positive integer")
        try:
            variants = parse_query_list(await self._llm(build_expand_prompt(q, n)))
        except Exception:
            variants = []
        seen = {_normalise(q)}
        out = [q]
        for v in variants:
            if len(out) > n:
                break
            key = _normalise(v)
            if key not in seen:
                seen.add(key)
                out.append(v)
        return out

    async def multi_search(self, question: str, n: int, k: int) -> List[dict]:
        if self._search is None:
            raise Exception("multiSearch needs a search function")
        queries = await self.expand(question, n)
        settled = await asyncio.gather(*(self._search(q, k) for q in queries), return_exceptions=True)
        ok = [r for r in settled if not isinstance(r, BaseException)]
        if not ok:
            raise settled[0]
        return _merge_max(ok, k)

    async def hyde_search(self, question: str, k: int) -> dict:
        if self._embed is None or self._vector_search is None:
            raise Exception("hydeSearch needs embed and vectorSearch")
        q = _check_question(question)

        async def passage() -> str:
            try:
                return (await self._llm(build_hyde_prompt(q))).strip()
            except Exception:
                return ""

        # The question vector and the hypothetical passage are independent: run them together.
        q_vec, hypo = await asyncio.gather(self._embed(q), passage())
        vectors = [q_vec]
        if hypo:
            vectors.append(await self._embed(hypo))
        lists = await asyncio.gather(*(self._vector_search(v, k) for v in vectors))
        return {"results": _merge_max(list(lists), k), "usedHypothetical": len(vectors) == 2}
