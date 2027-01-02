# L1: one regex per PII type (email; Indian mobile with optional +91/0 prefix), replace each
#     match with [TYPE], keeping match positions in the original text.
# L2: more patterns (card, Aadhaar-like, PAN) with digit-run guards; cards must pass Luhn.
#     Types run in priority order and a match overlapping an accepted one is dropped.
# L3: vault: tokenise each value as <TYPE_n>, keyed by a normalised spelling so repeats share a
#     token; restore with one regex pass over <TYPE_n> so restored text is never rescanned.

PRIORITY = ["EMAIL", "CARD", "AADHAAR", "PAN", "PHONE"]

# Python lookbehinds must be fixed-width, so "not after a digit with an optional separator"
# is written as two lookbehinds. re.ASCII keeps \d and \b ASCII-only, as in JavaScript.
_NO_DIGIT_BEFORE = r"(?<!\d)(?<!\d[ -])"
PATTERNS = {
    "EMAIL": re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}"),
    # 13-19 digits with optional single space/hyphen separators; checked with Luhn afterwards
    "CARD": re.compile(_NO_DIGIT_BEFORE + r"(?:\d[ -]?){12,18}\d(?![ -]?\d)", re.ASCII),
    # 12 digits, first digit 2-9, groups of 4 with the same separator (or none)
    "AADHAAR": re.compile(_NO_DIGIT_BEFORE + r"[2-9]\d{3}([ -]?)\d{4}\1\d{4}(?![ -]?\d)", re.ASCII),
    # 5 letters, 4 digits, 1 letter
    "PAN": re.compile(r"\b[A-Z]{5}\d{4}[A-Z]\b", re.ASCII),
    # optional +91 or 0, then 10 digits starting 6-9, optional break after 5 digits
    "PHONE": re.compile(r"(?<![\d+])(?:\+91[ -]?|0)?[6-9]\d{4}[ -]?\d{5}(?!\d)", re.ASCII),
}
TOKEN_RE = re.compile(r"<(EMAIL|PHONE|PAN|AADHAAR|CARD)_(\d+)>", re.ASCII)


def luhn_valid(input: str) -> bool:  # L2
    digits = re.sub(r"[ -]", "", input)
    if not re.fullmatch(r"[0-9]{2,}", digits):
        return False
    total = 0
    # from the right, double every second digit; subtract 9 if the result is above 9
    for i, ch in enumerate(reversed(digits)):
        d = int(ch)
        if i % 2 == 1:
            d *= 2
            if d > 9:
                d -= 9
        total += d
    return total % 10 == 0


def detect(text: str, types: List[str] = None) -> List[dict]:  # L2
    wanted = PRIORITY if types is None else types
    accepted = []
    for pii_type in PRIORITY:
        if pii_type not in wanted:
            continue
        for m in PATTERNS[pii_type].finditer(text):
            start, end = m.span()
            if pii_type == "CARD" and not luhn_valid(m.group()):
                continue
            if any(start < a["end"] and a["start"] < end for a in accepted):
                continue
            accepted.append({"type": pii_type, "value": m.group(), "start": start, "end": end})
    return sorted(accepted, key=lambda a: a["start"])


def _replace_matches(text: str, matches: List[dict], replacement) -> str:
    parts, last = [], 0
    for m in matches:
        parts.append(text[last:m["start"]])
        parts.append(replacement(m))
        last = m["end"]
    parts.append(text[last:])
    return "".join(parts)


def redact(text: str, opts: dict = None) -> dict:  # L1, L2
    found = detect(text, (opts or {}).get("types"))
    return {"text": _replace_matches(text, found, lambda m: f"[{m['type']}]"), "found": found}


def _normalize_value(pii_type: str, value: str) -> str:
    """Key used to decide that two spellings are the same value."""
    if pii_type == "EMAIL":
        return value.lower()
    if pii_type == "PHONE":
        return re.sub(r"\D", "", value)[-10:]  # drop +91 / 0 prefix
    if pii_type in ("CARD", "AADHAAR"):
        return re.sub(r"\D", "", value)
    return value


class PiiVault:  # L3
    def __init__(self):
        self._by_key = {}    # (type, normalised value) -> token
        self._by_token = {}  # token -> {'type', 'value'}, first spelling seen
        self._counters = Counter()

    def tokenize(self, text: str, opts: dict = None) -> str:
        def token_for(m: dict) -> str:
            key = (m["type"], _normalize_value(m["type"], m["value"]))
            token = self._by_key.get(key)
            if token is None:
                self._counters[m["type"]] += 1
                token = f"<{m['type']}_{self._counters[m['type']]}>"
                self._by_key[key] = token
                self._by_token[token] = {"type": m["type"], "value": m["value"]}
            return token

        return _replace_matches(text, detect(text, (opts or {}).get("types")), token_for)

    def restore(self, text: str) -> str:
        def value_for(m) -> str:
            entry = self._by_token.get(m.group())
            return entry["value"] if entry else m.group()

        return TOKEN_RE.sub(value_for, text)

    def mappings(self) -> List[dict]:
        return [{"token": t, "type": e["type"], "value": e["value"]} for t, e in self._by_token.items()]

    @property
    def size(self) -> int:
        return len(self._by_token)

    def clear(self) -> None:
        self._by_key.clear()
        self._by_token.clear()
        self._counters.clear()
