# Rule-based entity extraction (dates, amounts, emails) with normalization and confidence.
# L1: an ordered list of regex rules, each with a builder that can veto a match; all candidates
#     are collected, then overlaps are resolved greedily: earliest start, then longest, then most
#     confident. Offsets are UTF-16 code units (like JavaScript strings), so emoji count as two.
# L2: normalize_date accepts ISO, day-first numeric (/ . -) and month-name forms, validating the
#     day against the month (leap years included); parse_amount reads ₹/Rs/INR/$/USD markers,
#     comma grouping (Indian or western) and k/lakh/crore/million multipliers.
# L3: each rule carries a confidence (ambiguous day/month dates and marker-less "7 lakh" score
#     lower), min_confidence filters the result, and highlight splices rendered entities back
#     into the text after checking every span.

MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
MONTH = ('(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?'
         '|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)')
NUM = r'(\d+(?:,\d+)*(?:\.\d+)?)'  # commas only between digits
MULTIPLIER = {'k': 1e3, 'lakh': 1e5, 'lakhs': 1e5, 'crore': 1e7, 'crores': 1e7, 'cr': 1e7, 'million': 1e6, 'mn': 1e6}
FLAGS = re.ASCII | re.IGNORECASE  # ASCII: \b and \d behave as in JavaScript


# ---------- L2 helpers ----------

def _iso_date(y: int, m: int, d: int) -> Optional[str]:
    if not 1 <= m <= 12 or d < 1:
        return None
    leap = (y % 4 == 0 and y % 100 != 0) or y % 400 == 0
    days = [31, 29 if leap else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]
    return None if d > days else f'{y}-{m:02d}-{d:02d}'


def _month_index(name: str) -> int:
    return MONTHS.index(name[:3].lower()) + 1


def normalize_date(raw: str) -> Optional[str]:
    """Accepts YYYY-MM-DD, DD/MM/YYYY (also - and .), "12 March 2024", "March 12, 2024"."""
    s = raw.strip()
    m = re.fullmatch(r'(\d{4})-(\d{2})-(\d{2})', s, re.ASCII)
    if m:
        return _iso_date(int(m[1]), int(m[2]), int(m[3]))
    m = re.fullmatch(r'(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})', s, re.ASCII)
    if m:  # Indian convention: day first.
        return _iso_date(int(m[3]), int(m[2]), int(m[1]))
    m = re.fullmatch(rf'(\d{{1,2}})(?:st|nd|rd|th)? {MONTH},? (\d{{4}})', s, FLAGS)
    if m:
        return _iso_date(int(m[3]), _month_index(m[2]), int(m[1]))
    m = re.fullmatch(rf'{MONTH} (\d{{1,2}})(?:st|nd|rd|th)?,? (\d{{4}})', s, FLAGS)
    if m:
        return _iso_date(int(m[3]), _month_index(m[1]), int(m[2]))
    return None


def parse_amount(raw: str) -> Optional[dict]:
    """Parses "₹1,50,000", "Rs. 500", "INR 2,500.50", "$20", "USD 3k", "2.5 crore"."""
    m = re.fullmatch(rf'(₹|Rs\.?|INR|\$|USD)?\s?{NUM}(?:\s?([a-z]+))?', raw.strip(), FLAGS)
    if not m:
        return None
    marker = m[1].upper() if m[1] else None
    word = m[3].lower() if m[3] else None
    if not marker and not word:
        return None  # a bare number is not money
    mult = 1
    if word:
        if word not in MULTIPLIER:
            return None
        mult = MULTIPLIER[word]
    currency = 'USD' if marker in ('$', 'USD') else 'INR'
    value = math.floor(float(m[2].replace(',', '')) * mult * 100 + 0.5) / 100
    return {'currency': currency, 'value': value} if math.isfinite(value) else None


# ---------- rules: (type, pattern, build) where build returns (normalized, confidence) or None ----------

def _date_rule(confidence: float):
    def build(m: 're.Match'):
        iso = normalize_date(m[0])
        return (iso, confidence) if iso else None
    return build


def _numeric_date(m: 're.Match'):
    iso = normalize_date(m[0])
    # 05/03/2024 could be 5 March or May 3; 25/03/2024 can only be day-first.
    return (iso, 0.9 if int(m[1]) > 12 else 0.7) if iso else None


def _amount_rule(confidence: float):
    def build(m: 're.Match'):
        money = parse_amount(m[0])
        return (money, confidence) if money else None
    return build


RULES = [
    ('email', re.compile(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}', re.ASCII),
     lambda m: (m[0].lower(), 0.99)),
    ('date', re.compile(r'\b\d{4}-\d{2}-\d{2}\b', re.ASCII), _date_rule(0.95)),
    ('date', re.compile(r'\b(\d{1,2})[/.-](\d{1,2})[/.-]\d{4}\b', re.ASCII), _numeric_date),
    ('date', re.compile(rf'\b\d{{1,2}}(?:st|nd|rd|th)? {MONTH},? \d{{4}}\b', FLAGS), _date_rule(0.9)),
    ('date', re.compile(rf'\b{MONTH} \d{{1,2}}(?:st|nd|rd|th)?,? \d{{4}}\b', FLAGS), _date_rule(0.9)),
    ('amount', re.compile(rf'(?:₹|\bRs\.?|\bINR|\$|\bUSD)\s?{NUM}(?:\s?(?:lakhs?|crores?|cr|k|million|mn)\b)?', FLAGS),
     _amount_rule(0.95)),
    # No currency marker: "lakh" and "crore" are Indian units, so INR, but less certain.
    ('amount', re.compile(r'\b\d+(?:\.\d+)?\s?(?:lakhs?|crores?)\b', FLAGS), _amount_rule(0.75)),
]


def _utf16_positions(text: str) -> List[int]:
    """pos[i] = UTF-16 offset of code point i (pos[len(text)] is the UTF-16 length)."""
    pos = [0]
    for ch in text:
        pos.append(pos[-1] + (2 if ord(ch) > 0xFFFF else 1))
    return pos


# ---------- L1 / L3 ----------

def extract_entities(text: str, opts: dict = None) -> List[dict]:
    min_conf = (opts or {}).get('minConfidence')
    min_conf = 0 if min_conf is None else min_conf
    if not 0 <= min_conf <= 1:
        raise ValueError('minConfidence must be between 0 and 1')
    pos = _utf16_positions(text)
    candidates = []
    for kind, pattern, build in RULES:
        for m in pattern.finditer(text):
            built = build(m)
            if built:
                normalized, confidence = built
                candidates.append({'type': kind, 'text': m[0], 'start': pos[m.start()], 'end': pos[m.end()],
                                   'normalized': normalized, 'confidence': confidence})

    # Resolve overlaps: earliest start wins, then the longest, then the most confident.
    candidates.sort(key=lambda c: (c['start'], -c['end'], -c['confidence']))
    kept = []
    last_end = -1
    for c in candidates:
        if c['start'] >= last_end:
            kept.append(c)
            last_end = c['end']
    return [e for e in kept if e['confidence'] >= min_conf]


def highlight(text: str, entities: List[dict],
              render: Callable[[dict], str] = lambda e: f"[[{e['type']}:{e['text']}]]") -> str:
    index_of = {u: i for i, u in enumerate(_utf16_positions(text))}  # UTF-16 offset -> code point index
    out = []
    pos = 0
    for e in sorted(entities, key=lambda e: e['start']):
        start, end = index_of.get(e['start']), index_of.get(e['end'])
        if start is None or end is None or start >= end or text[start:end] != e['text']:
            raise RuntimeError(f"bad span for \"{e['text']}\"")
        if start < pos:
            raise RuntimeError('entities overlap')
        out.append(text[pos:start])
        out.append(render(e))
        pos = end
    out.append(text[pos:])
    return ''.join(out)
