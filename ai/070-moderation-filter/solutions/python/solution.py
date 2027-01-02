# L1: one case-insensitive regex per term, words joined by \s+, guarded so no letter or digit
#     touches either end (no matches inside "class" or "assess"); mask stars the matched spans.
# L2: obfuscation: build a "skeleton" of the text (lowercase, leetspeak mapped, only letters and
#     digits kept, each remembering its original position) and match a per-term regex where a run
#     of one letter matches 1 or 3+ copies (stretched letters, but "good" is not "god"); '1' may
#     stand for i or l. The original characters around a match must not be word-ish.
# L3: terms carry category and severity; action = block when the max severity reaches blockAt,
#     flag otherwise; matches that fall inside an allowlisted phrase are ignored.

import unicodedata

RANK = {"low": 1, "medium": 2, "high": 3}

# Leetspeak -> letter. '1' becomes a marker that can stand for either 'i' or 'l'.
ONE = "\u0131"
LEET = {"0": "o", "1": ONE, "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s"}


def _is_alnum(ch: str) -> bool:
    return bool(ch) and unicodedata.category(ch)[0] in "LN"


def _is_wordish(ch: str) -> bool:
    return _is_alnum(ch) or ch in ("@", "$")


def _plain_regex(term: str):
    body = r"\s+".join(re.escape(w) for w in term.split())
    # [^\W_] = a letter or digit
    return re.compile(rf"(?<![^\W_]){body}(?![^\W_])", re.IGNORECASE)


def _find_plain(text: str, pattern) -> List[Tuple[int, int]]:
    return [m.span() for m in pattern.finditer(text)]


def _skeleton_regex(term: str):
    """A run of one letter in the term matches exactly 1 or 3+ copies in the text, but not 2."""
    letters = [c for c in term if _is_alnum(c)]
    src = []
    for c, run in itertools.groupby(letters):
        n = len(list(run))
        cls = f"[{c}{ONE}]" if c in ("i", "l") else re.escape(c)
        src.append(f"{cls}(?:{cls}{cls}+)?" if n == 1 else f"{cls}{{{n},}}")
    return re.compile("".join(src))


def _build_skeleton(text: str):
    """Lowercased, leet-mapped letters only, each remembering its index in the original."""
    chars, origin = [], []
    for i, ch in enumerate(text):
        lower = ch.lower()
        mapped = LEET.get(lower) or (lower if _is_alnum(lower[0]) else None)
        if mapped is not None:
            chars.append(mapped)
            origin.extend([i] * len(mapped))
    return "".join(chars), origin


def _find_skeleton(text: str, pattern) -> List[Tuple[int, int]]:
    skeleton, origin = _build_skeleton(text)
    out, pos = [], 0
    while True:
        m = pattern.search(skeleton, pos)
        if not m:
            return out
        start, end = origin[m.start()], origin[m.end() - 1] + 1
        before = text[start - 1] if start > 0 else ""
        after = text[end] if end < len(text) else ""
        if not _is_wordish(before) and not _is_wordish(after):
            out.append((start, end))
            pos = m.end()
        else:
            pos = m.start() + 1  # boundary failed: retry from the next skeleton position


class ModerationFilter:  # L1, L2, L3
    def __init__(self, opts: dict):
        self._obfuscation = opts.get("detectObfuscation", False)
        self._block_at = opts.get("blockAt", "high")
        self._terms = []
        for t in opts["terms"]:
            cfg = {"term": t} if isinstance(t, str) else t
            term = cfg["term"].strip().lower()
            if not any(_is_alnum(c) for c in term):
                raise ValueError(f'invalid term: "{cfg["term"]}"')
            self._terms.append({
                "term": term,
                "category": cfg.get("category") or "general",
                "severity": cfg.get("severity") or "medium",
                "plain": _plain_regex(term),
                "skeleton": _skeleton_regex(term),
            })
        self._allowlist = [_plain_regex(p) for p in opts.get("allowlist") or []]

    def check(self, text: str) -> dict:
        allowed = [span for p in self._allowlist for span in _find_plain(text, p)]
        matches = []
        for t in self._terms:
            spans = _find_skeleton(text, t["skeleton"]) if self._obfuscation else _find_plain(text, t["plain"])
            for start, end in spans:
                if any(s <= start and end <= e for s, e in allowed):
                    continue  # inside an allowed phrase
                matches.append({"term": t["term"], "category": t["category"], "severity": t["severity"],
                                "start": start, "end": end, "text": text[start:end]})
        matches.sort(key=lambda m: (m["start"], -m["end"]))

        max_severity = max((m["severity"] for m in matches), key=RANK.get, default=None)
        if max_severity is None:
            action = "allow"
        else:
            action = "block" if RANK[max_severity] >= RANK[self._block_at] else "flag"
        return {
            "flagged": bool(matches),
            "action": action,
            "maxSeverity": max_severity,
            "categories": sorted({m["category"] for m in matches}),
            "matches": matches,
        }

    def mask(self, text: str) -> str:
        chars = list(text)
        for m in self.check(text)["matches"]:
            chars[m["start"]:m["end"]] = "*" * (m["end"] - m["start"])
        return "".join(chars)
