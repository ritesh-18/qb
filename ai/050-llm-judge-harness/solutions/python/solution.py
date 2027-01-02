# Approach
# L1: the judge prompt lists rubric, criteria, input, response, optional reference and the
#     "Score: <min..max>" instruction. parse_score prefers the first flat JSON object with a
#     numeric "score", else the last "score: N"; out-of-range means None. run_judge awaits
#     the LLM case by case, retrying unparseable replies and errors up to max_retries times.
# L2: compare_pair asks twice with the order swapped, maps the second verdict back to the
#     original labels, and calls a disagreement a tie (position bias). summarize_pairs counts.
# L3: Cohen's kappa from observed agreement po and chance agreement pe computed from each
#     rater's label frequencies; agreement() first drops positions where the judge gave None.
import json

JSON_OBJECT = re.compile(r"\{[^{}]*\}")
SCORE = re.compile(r"score\s*[:=]\s*(-?\d+(?:\.\d+)?)", re.IGNORECASE)
VERDICT = re.compile(r"verdict\s*[:=]\s*\**\s*(a|b|tie)\b", re.IGNORECASE)


# ---------- L1: pointwise scoring ----------

def build_judge_prompt(rubric: dict, c: dict) -> str:
    scale = rubric["scale"]
    parts = [
        f'You are grading a response using the rubric "{rubric["name"]}".',
        f"Criteria:\n{rubric['criteria']}",
        f"Input:\n{c['input']}",
        f"Response:\n{c['output']}",
    ]
    if c.get("reference") is not None:
        parts.append(f"Reference answer:\n{c['reference']}")
    parts.append(
        f'Explain your reasoning briefly, then end with a line "Score: <integer from {scale["min"]} to {scale["max"]}>".'
    )
    return "\n\n".join(parts)


def _is_number(x) -> bool:
    return isinstance(x, (int, float)) and not isinstance(x, bool)


def _json_score(text: str) -> Optional[float]:
    for m in JSON_OBJECT.finditer(text):
        try:
            obj = json.loads(m.group(0))
        except ValueError:
            continue  # not JSON, keep looking
        if isinstance(obj, dict) and _is_number(obj.get("score")):
            return obj["score"]
    return None


def parse_score(text: str, scale: dict) -> Optional[float]:
    value = _json_score(text)
    if value is None:
        matches = SCORE.findall(text)
        if matches:
            value = float(matches[-1])  # the last one: reasoning often mentions scores first
            if value.is_integer():
                value = int(value)
    if value is None or not math.isfinite(value):
        return None
    return value if scale["min"] <= value <= scale["max"] else None


async def run_judge(llm: Callable[[str], Awaitable[str]], rubric: dict, cases: List[dict], opts: dict = None) -> List[dict]:
    max_retries = (opts or {}).get("maxRetries")
    max_attempts = 1 + (1 if max_retries is None else max_retries)
    results = []
    for c in cases:
        prompt = build_judge_prompt(rubric, c)
        raw, error, score, attempts = '', None, None, 0
        while attempts < max_attempts:
            attempts += 1
            try:
                raw = await llm(prompt)
                score = parse_score(raw, rubric["scale"])
                error = None if score is not None else 'unparseable score'
            except Exception as e:
                raw, error = '', str(e)
            if score is not None:
                break
        result = {"id": c["id"], "score": score, "raw": raw, "attempts": attempts}
        if error is not None:
            result["error"] = error
        results.append(result)
    return results


# ---------- L2: pairwise with position swap ----------

def build_pairwise_prompt(input: str, first: str, second: str) -> str:
    return "\n\n".join([
        'Compare two responses to the same input. Judge only quality; ignore length and order.',
        f"Input:\n{input}",
        f"[A]\n{first}",
        f"[B]\n{second}",
        'End with a line "Verdict: A", "Verdict: B" or "Verdict: tie".',
    ])


def parse_verdict(text: str) -> Optional[str]:
    matches = VERDICT.findall(text)
    if not matches:
        return None
    v = matches[-1].lower()
    return 'tie' if v == 'tie' else v.upper()


def _swap(v: Optional[str]) -> Optional[str]:
    return {'A': 'B', 'B': 'A'}.get(v, v)


async def compare_pair(llm: Callable[[str], Awaitable[str]], c: dict) -> dict:
    v1 = parse_verdict(await llm(build_pairwise_prompt(c["input"], c["outputA"], c["outputB"])))
    v2 = _swap(parse_verdict(await llm(build_pairwise_prompt(c["input"], c["outputB"], c["outputA"]))))
    if v1 is None or v2 is None:
        winner, consistent = None, False
    elif v1 == v2:
        winner, consistent = v1, True
    else:
        winner, consistent = 'tie', False  # the verdict flipped with the order: position bias
    return {"id": c["id"], "winner": winner, "consistent": consistent, "verdicts": [v1, v2]}


def summarize_pairs(results: List[dict]) -> dict:
    wins = Counter(r["winner"] for r in results)
    invalid = wins[None]
    inconsistent = sum(1 for r in results if r["winner"] is not None and not r["consistent"])
    a, b, ties = wins['A'], wins['B'], wins['tie']
    valid = a + b + ties
    return {
        "aWins": a,
        "bWins": b,
        "ties": ties,
        "inconsistent": inconsistent,
        "invalid": invalid,
        "winRateB": (b + 0.5 * ties) / valid if valid else 0,
    }


# ---------- L3: agreement with human labels ----------

def cohens_kappa(a: List[Any], b: List[Any]) -> float:
    if len(a) != len(b):
        raise ValueError("label lists must have the same length")
    if not a:
        raise ValueError("no labels")
    n = len(a)
    po = sum(x == y for x, y in zip(a, b)) / n
    count_a, count_b = Counter(a), Counter(b)
    pe = sum((ca / n) * (count_b[label] / n) for label, ca in count_a.items())
    if pe == 1:
        return 1  # both raters used one identical label everywhere
    return (po - pe) / (1 - pe)


def agreement(judge: List[Optional[Any]], human: List[Any]) -> dict:
    if len(judge) != len(human):
        raise ValueError("label lists must have the same length")
    pairs = [(j, h) for j, h in zip(judge, human) if j is not None]
    n = len(pairs)
    if n == 0:
        return {"n": 0, "skipped": len(judge), "accuracy": 0, "kappa": 0}
    a = [j for j, _ in pairs]
    b = [h for _, h in pairs]
    accuracy = sum(x == y for x, y in pairs) / n
    return {"n": n, "skipped": len(judge) - n, "accuracy": accuracy, "kappa": cohens_kappa(a, b)}
