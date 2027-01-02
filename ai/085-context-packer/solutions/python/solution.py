# L1: rank by score (ties by id), then greedily take every chunk whose token cost still fits
#     the budget; a chunk that does not fit is dropped but the scan continues.
# L2: with dedupe, skip (for free) chunks whose normalised text was already taken or whose
#     range overlaps a taken chunk of the same source; 'source' order groups by source
#     (best source first) and sorts each group by position.
# L3: 'edges' order puts the best chunks at both ends ([r0, r2, r4, ..., r3, r1]) against
#     lost-in-the-middle; buildContext numbers the blocks [1], [2], ... and resolveCitations
#     maps the [n] markers of an answer back to their sources.


def _norm(s):
    return " ".join(s.split()).lower()


def _overlaps(a, b):
    return a["source"] == b["source"] and a["start"] < b["end"] and b["start"] < a["end"]


def _edges_order(ranked):
    """Best first, then worst in the middle: [r0, r2, r4, ..., r3, r1]."""
    return ranked[0::2] + ranked[1::2][::-1]


def _source_order(ranked):
    groups = {}  # insertion order = rank of each source's best chunk
    for c in ranked:
        groups.setdefault(c["source"], []).append(c)
    return [c for g in groups.values() for c in sorted(g, key=lambda c: c["start"])]


def pack(chunks: List[dict], budget: int, opts: dict) -> dict:
    if budget != int(budget) or budget < 0:
        raise ValueError("budget must be a non-negative integer")
    count_tokens = opts["countTokens"]
    overhead = opts.get("overheadPerChunk") or 0
    ids = set()
    for c in chunks:
        if c["id"] in ids:
            raise Exception(f"duplicate id: {c['id']}")
        ids.add(c["id"])
    ranked = sorted(chunks, key=lambda c: (-c["score"], c["id"]))

    selected, dropped = [], []
    seen_text = set()
    used = 0
    for c in ranked:
        if opts.get("dedupe") and (_norm(c["text"]) in seen_text or any(_overlaps(s, c) for s in selected)):
            dropped.append(c["id"])  # a duplicate costs nothing and adds nothing
            continue
        cost = count_tokens(c["text"]) + overhead
        if used + cost > budget:
            dropped.append(c["id"])  # keep going: a smaller, lower-ranked chunk may still fit
            continue
        used += cost
        selected.append(c)
        seen_text.add(_norm(c["text"]))

    order = opts.get("order") or "score"
    if order == "edges":
        selected = _edges_order(selected)
    elif order == "source":
        selected = _source_order(selected)
    return {"chunks": selected, "usedTokens": used, "dropped": dropped}


def build_context(chunks: List[dict], budget: int, opts: dict) -> dict:
    packed = pack(chunks, budget, opts)
    citations = {}
    blocks = []
    for i, c in enumerate(packed["chunks"], 1):
        citations[str(i)] = {"id": c["id"], "source": c["source"], "start": c["start"], "end": c["end"]}
        blocks.append(f"[{i}] {c['text']}")
    return {"text": "\n\n".join(blocks), "citations": citations, "usedTokens": packed["usedTokens"]}


def resolve_citations(answer: str, citations: Dict[str, dict]) -> dict:
    seen = set()
    cited, unknown = [], []
    for m in re.finditer(r"\[(\d+)\]", answer):
        n = int(m.group(1))
        if n in seen:
            continue
        seen.add(n)
        c = citations.get(str(n))
        if c:
            cited.append(c)
        else:
            unknown.append(n)
    sources = list(dict.fromkeys(c["source"] for c in cited))
    return {"cited": cited, "sources": sources, "unknown": unknown}
