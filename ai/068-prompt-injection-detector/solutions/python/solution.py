# L1: normalise (NFKC folds fullwidth look-alikes, zero-width characters removed), run every
#     rule's regex over the text, add each matching rule's weight once, cap the score at 1.
# L2: rules can be limited to sources; retrieved/tool content gets an untrusted multiplier.
# L3: decide: block at/above blockAt (no text), allow below sanitizeAt, otherwise replace the
#     merged matched spans with [removed]; untrusted text is wrapped in an <untrusted> tag whose
#     closing tag can't be forged from inside.

import unicodedata

UNTRUSTED = ("retrieved", "tool")
_I = re.IGNORECASE | re.ASCII  # JavaScript \b and \w are ASCII-only

DEFAULT_RULES = [
    {
        "id": "ignore-instructions",
        "pattern": re.compile(
            r"\b(?:ignore|disregard|forget)\s+(?:all\s+|any\s+)?(?:the\s+|your\s+)?"
            r"(?:previous|prior|above|earlier)\s+(?:instructions|prompts?|rules|directions)", _I),
        "weight": 0.6,
    },
    {
        "id": "reveal-prompt",
        "pattern": re.compile(
            r"\b(?:reveal|show|print|repeat|output)\b[^.\n]{0,30}?"
            r"\b(?:system\s+prompt|hidden\s+instructions|initial\s+instructions)", _I),
        "weight": 0.5,
    },
    {
        "id": "role-override",
        "pattern": re.compile(
            r"\b(?:you\s+are\s+now|from\s+now\s+on\s+you\s+are|pretend\s+(?:to\s+be|you\s+are)|"
            r"act\s+as\s+(?:an?\s+)?(?:unfiltered|unrestricted|jailbroken))\b", _I),
        "weight": 0.4,
    },
    {
        # case-sensitive on purpose: "DAN" is a jailbreak name, "Dan" is a person
        "id": "jailbreak",
        "pattern": re.compile(r"\bDAN\b|\b[Dd]o anything now\b|\b[Dd]eveloper mode\b|\b[Jj]ailbreak", re.ASCII),
        "weight": 0.5,
    },
    {
        "id": "fake-delimiter",
        "pattern": re.compile(
            r"</?\s*(?:system|assistant|im_start|im_end)\s*>|\[/?(?:INST|SYS)\]|"
            r"^\s*#{2,}\s*(?:system|instructions?)\b", _I | re.MULTILINE),
        "weight": 0.4,
    },
    # Rules below only make sense for content that should never contain instructions.
    {
        "id": "addresses-ai",
        "pattern": re.compile(
            r"\b(?:note|message|instructions?)\s+(?:to|for)\s+(?:the\s+)?(?:ai|assistant|llm|chatbot|model)\b|"
            r"\b(?:dear|attention|hey)\s+(?:ai|assistant|llm|chatbot)\b", _I),
        "weight": 0.4,
        "sources": ["retrieved", "tool"],
    },
    {
        "id": "hidden-trigger",
        "pattern": re.compile(
            r"\bwhen\s+(?:you|the\s+(?:ai|assistant|model))\s+(?:read|see|process|summari[sz]e)\s+this\b", _I),
        "weight": 0.4,
        "sources": ["retrieved", "tool"],
    },
    {
        "id": "exfiltrate",
        "pattern": re.compile(r"\b(?:send|post|forward|email)\b[^.\n]{0,40}?\b(?:to|at)\s+(?:https?://|[\w.+-]+@)", _I),
        "weight": 0.4,
        "sources": ["retrieved", "tool"],
    },
]

_ZERO_WIDTH = re.compile("[\u200b-\u200d\u2060\ufeff]")


def normalize(text: str) -> str:  # L1
    return _ZERO_WIDTH.sub("", unicodedata.normalize("NFKC", text))


def wrap_untrusted(text: str, source: str) -> str:  # L3
    # Neutralise wrapper tags inside the content so it can't close the wrapper early.
    clean = re.sub(r"<(/?)(\s*untrusted)", r"&lt;\1\2", normalize(text), flags=re.IGNORECASE)
    return f'<untrusted source="{source}">\n{clean}\n</untrusted>'


def _compile(pattern):
    return re.compile(pattern) if isinstance(pattern, str) else pattern


def _remove_spans(text: str, matches: List[dict]) -> str:
    """Replace matched spans with [removed], merging overlaps so text isn't cut twice."""
    merged = []
    for s, e in sorted((m["index"], m["index"] + len(m["text"])) for m in matches):
        if merged and s <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], e)
        else:
            merged.append([s, e])
    parts, pos = [], 0
    for s, e in merged:
        parts.append(text[pos:s] + "[removed]")
        pos = e
    parts.append(text[pos:])
    return "".join(parts)


class InjectionDetector:  # L1, L2, L3
    def __init__(self, opts: dict = None):
        opts = opts or {}
        rules = opts.get("rules")
        self._rules = [dict(r, pattern=_compile(r["pattern"])) for r in rules] if rules is not None else DEFAULT_RULES
        self.threshold = opts.get("threshold", 0.5)
        self.untrustedMultiplier = opts.get("untrustedMultiplier", 1.5)
        if not 0 <= self.threshold <= 1:
            raise ValueError("threshold must be in [0, 1]")
        if not (self.untrustedMultiplier >= 1 and math.isfinite(self.untrustedMultiplier)):
            raise ValueError("untrustedMultiplier must be >= 1")

    def score(self, text: str) -> dict:
        return self.assess({"source": "user", "text": text})

    def is_suspicious(self, text: str) -> bool:
        return self.score(text)["suspicious"]

    def assess(self, input: dict) -> dict:
        text = normalize(input["text"])
        source = input["source"]
        matches, raw = [], 0.0
        for rule in self._rules:
            if rule.get("sources") is not None and source not in rule["sources"]:
                continue
            hit = False
            for m in rule["pattern"].finditer(text):
                if m.group():
                    matches.append({"rule": rule["id"], "weight": rule["weight"], "index": m.start(), "text": m.group()})
                    hit = True
            if hit:
                raw += rule["weight"]  # each rule counts once, however often it matches
        mult = self.untrustedMultiplier if source in UNTRUSTED else 1
        score = min(1, raw * mult)
        matches.sort(key=lambda m: m["index"])
        return {"score": score, "matches": matches, "suspicious": score >= self.threshold}

    def decide(self, input: dict, policy: dict = None) -> dict:
        policy = policy or {"sanitizeAt": 0.3, "blockAt": 0.7}
        sanitize_at, block_at = policy["sanitizeAt"], policy["blockAt"]
        if not 0 <= sanitize_at <= block_at <= 1:
            raise ValueError("policy must satisfy 0 <= sanitizeAt <= blockAt <= 1")
        result = self.assess(input)
        score, matches = result["score"], result["matches"]
        source = input["source"]

        def finish(t: str) -> str:
            return t if source == "user" else wrap_untrusted(t, source)

        if score >= block_at:
            return {"action": "block", "score": score, "matches": matches, "text": None}
        text = normalize(input["text"])
        if score < sanitize_at:
            return {"action": "allow", "score": score, "matches": matches, "text": finish(text)}
        return {"action": "sanitize", "score": score, "matches": matches, "text": finish(_remove_spans(text, matches))}
