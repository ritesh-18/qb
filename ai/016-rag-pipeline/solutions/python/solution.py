# Approach
# L1: trim the question, retrieve k chunks, dedupe by id (keeping retriever order), build the
#     numbered prompt, await the LLM and trim its reply.
# L2: a regex finds [n] and [n, m, ...] markers; each number is classified once, in order of
#     first appearance, as a valid citation (chunks[n-1]) or an invalid one.
# L3: drop chunks below min_score; refuse without calling the LLM when nothing is left, and
#     treat an exact REFUSAL reply as refused. answer_json serialises only the valid sources.
import json

REFUSAL = "I don't know based on the provided sources."
_CITATION = re.compile(r"\[([0-9]+(?:\s*,\s*[0-9]+)*)\]")


def build_prompt(question: str, chunks: List[dict]) -> str:
    sources = "\n".join(f"[{i}] {c['text']}" for i, c in enumerate(chunks, start=1))
    return "\n".join([
        "Answer the question using only the sources below. Cite sources by number, like [1]. "
        f'If the sources do not contain the answer, say "{REFUSAL}"',
        "",
        "Sources:",
        sources,
        "",
        f"Question: {question}",
        "Answer:",
    ])


def parse_citations(answer: str, chunks: List[dict]) -> dict:
    citations, invalid, seen = [], [], set()
    for m in _CITATION.finditer(answer):
        for part in m.group(1).split(","):
            n = int(part.strip())
            if n in seen:
                continue
            seen.add(n)
            if 1 <= n <= len(chunks):
                citations.append({"n": n, "chunkId": chunks[n - 1]["id"]})
            else:
                invalid.append(n)
    return {"citations": citations, "invalidCitations": invalid}


class RagPipeline:
    def __init__(self, opts: dict):
        self._retriever = opts["retriever"]
        self._llm = opts["llm"]
        self._k = opts.get("k", 4)
        self._min_score = opts.get("minScore", -math.inf)
        if not isinstance(self._k, int) or isinstance(self._k, bool) or self._k < 1:
            raise ValueError("k must be a positive integer")

    async def answer(self, question: str) -> dict:
        q = question.strip()
        if not q:
            raise Exception("question must not be empty")

        retrieved = await self._retriever(q, self._k)
        seen, chunks = set(), []
        for c in retrieved:
            if c["id"] in seen:
                continue
            seen.add(c["id"])
            if c["score"] >= self._min_score:
                chunks.append(c)
        chunks = chunks[:self._k]

        if not chunks:  # weak retrieval: refuse without spending an LLM call
            return {"answer": REFUSAL, "chunks": [], "citations": [], "invalidCitations": [],
                    "grounded": False, "refused": True}

        answer = (await self._llm(build_prompt(q, chunks))).strip()
        if answer == REFUSAL:
            return {"answer": answer, "chunks": chunks, "citations": [], "invalidCitations": [],
                    "grounded": False, "refused": True}
        parsed = parse_citations(answer, chunks)
        return {
            "answer": answer,
            "chunks": chunks,
            "citations": parsed["citations"],
            "invalidCitations": parsed["invalidCitations"],
            "grounded": bool(parsed["citations"]) and not parsed["invalidCitations"],
            "refused": False,
        }

    async def answer_json(self, question: str) -> str:
        r = await self.answer(question)
        by_id = {c["id"]: c for c in r["chunks"]}
        sources = [{"n": c["n"], "id": c["chunkId"], "text": by_id[c["chunkId"]]["text"]}
                   for c in r["citations"]]
        return json.dumps({"answer": r["answer"], "refused": r["refused"], "sources": sources},
                          separators=(",", ":"), ensure_ascii=False)
