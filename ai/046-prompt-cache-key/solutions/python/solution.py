# Approach
# L1: walk both strings until the first differing character; the common prefix of many
#     prompts is the shortest pairwise prefix with the first one. Cacheable length rounds the
#     prefix down to min_tokens plus whole increments.
#     Lengths are in UTF-16 code units, as the README asks, so an emoji counts as 2.
# L2: a stable sort by a volatility rank puts static text first. Cache busters are found
#     with two regexes (ISO date/time, UUID), merged by match position.
# L3: for each prompt, the longest prefix shared with any earlier prompt is priced as cached
#     (rounded by cacheable_length, capped at the prompt's own tokens); the rest is full price.

RANK = {'static': 0, 'daily': 1, 'session': 2, 'request': 3}

BUSTERS = [
    re.compile(r"\b\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?\b", re.ASCII),
    re.compile(r"\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b", re.ASCII | re.IGNORECASE),
]


def _utf16(s: str) -> bytes:
    return s.encode("utf-16-le", "surrogatepass")


def _utf16_slice(s: str, units: int) -> str:
    """s[:units] where units counts UTF-16 code units (like JS String.slice)."""
    return _utf16(s)[:2 * units].decode("utf-16-le", "surrogatepass")


def common_prefix_length(a: str, b: str) -> int:
    """Number of leading UTF-16 code units the two strings share."""
    ua, ub = _utf16(a), _utf16(b)
    n = min(len(ua), len(ub)) // 2
    i = 0
    while i < n and ua[2 * i:2 * i + 2] == ub[2 * i:2 * i + 2]:
        i += 1
    return i


def common_prefix(prompts: List[str]) -> str:
    if not prompts:
        return ''
    first = prompts[0]
    return _utf16_slice(first, min(common_prefix_length(first, p) for p in prompts))


def cacheable_length(prefix_tokens: int, rules: dict) -> int:
    min_tokens, increment = rules["minTokens"], rules["increment"]
    if not min_tokens >= 1 or not increment >= 1:
        raise ValueError("minTokens and increment must be >= 1")
    if prefix_tokens < min_tokens:
        return 0
    return min_tokens + (prefix_tokens - min_tokens) // increment * increment


def order_sections(sections: List[dict]) -> List[dict]:
    return sorted(sections, key=lambda s: RANK[s["volatility"]])  # sorted() is stable


def build_prompt(sections: List[dict], separator: str = '\n\n') -> str:
    return separator.join(s["text"] for s in order_sections(sections))


def find_cache_busters(text: str) -> List[str]:
    found = [(m.start(), m.group(0)) for regex in BUSTERS for m in regex.finditer(text)]
    return [match for _, match in sorted(found, key=lambda f: f[0])]


def lint_sections(sections: List[dict]) -> List[dict]:
    return [
        {"section": s["name"], "match": match}
        for s in sections
        if s["volatility"] == 'static'
        for match in find_cache_busters(s["text"])
    ]


def estimate_savings(prompts: List[str], opts: dict) -> dict:
    count = opts["countTokens"]
    total_tokens = 0
    cached_tokens = 0
    for i, p in enumerate(prompts):
        tokens = count(p)
        total_tokens += tokens
        best = max((common_prefix_length(prompts[j], p) for j in range(i)), default=0)
        if best > 0:
            cached_tokens += min(tokens, cacheable_length(count(_utf16_slice(p, best)), opts))
    cost_without = total_tokens * opts["inputPerMillion"] / 1_000_000
    cost_with = ((total_tokens - cached_tokens) * opts["inputPerMillion"] + cached_tokens * opts["cachedPerMillion"]) / 1_000_000
    savings = cost_without - cost_with
    return {
        "requests": len(prompts),
        "totalTokens": total_tokens,
        "cachedTokens": cached_tokens,
        "costWithoutCache": cost_without,
        "costWithCache": cost_with,
        "savings": savings,
        "savingsPct": 0 if cost_without == 0 else savings / cost_without * 100,
    }
