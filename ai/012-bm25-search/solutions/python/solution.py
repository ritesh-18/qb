# Approach
# L1: tokenize keeps runs of Unicode letters, marks and digits (checked with unicodedata).
#     The index keeps per-document term frequencies and, per field, postings (term -> ids)
#     plus the total token length, so BM25 can be computed from exact N, df and avgdl.
# L2: title and text are scored separately with their own df/avgdl and combined by weight.
#     A quoted phrase adds phrase_boost to already-scored docs that contain it consecutively.
# L3: remove() subtracts a document's contribution from every statistic, so any sequence of
#     add/remove/update gives the same scores as a fresh build. Stopwords drop before stemming.
import unicodedata

FIELDS = ("title", "text")


def simple_stem(word: str) -> str:
    if len(word) > 4 and word.endswith("ies"):
        return word[:-3] + "y"
    if len(word) > 5 and word.endswith("ing"):
        return word[:-3]
    if len(word) > 4 and word.endswith("ed"):
        return word[:-2]
    if len(word) > 3 and word.endswith("s") and not word.endswith("ss"):
        return word[:-1]
    return word


def _is_word_char(ch: str) -> bool:
    return unicodedata.category(ch)[0] in "LMN"


def _raw_words(text: str) -> List[str]:
    words, cur = [], []
    for ch in text.lower():
        if _is_word_char(ch):
            cur.append(ch)
        elif cur:
            words.append("".join(cur))
            cur = []
    if cur:
        words.append("".join(cur))
    return words


def tokenize(text: str, opts: dict = None) -> List[str]:
    opts = opts or {}
    stopwords = opts.get("stopwords") or set()
    stem = opts.get("stem", False)
    out = []
    for w in _raw_words(text):
        if w in stopwords:
            continue  # stopwords are checked before stemming
        out.append(simple_stem(w) if stem else w)
    return out


def _contains_phrase(tokens: List[str], phrase: List[str]) -> bool:
    n = len(phrase)
    return any(tokens[i:i + n] == phrase for i in range(len(tokens) - n + 1))


class BM25Index:
    def __init__(self, opts: dict = None):
        opts = opts or {}
        self._k1 = opts.get("k1", 1.2)
        self._b = opts.get("b", 0.75)
        fw = opts.get("fieldWeights") or {}
        self._weights = {"title": fw.get("title", 1), "text": fw.get("text", 1)}
        self._phrase_boost = opts.get("phraseBoost", 0)
        if self._weights["title"] < 0 or self._weights["text"] < 0:
            raise ValueError("field weights must be >= 0")
        if self._phrase_boost < 0:
            raise ValueError("phraseBoost must be >= 0")
        sw = opts.get("stopwords")
        self._tok_opts = {
            "stopwords": {w.lower() for w in sw} if sw else None,
            "stem": opts.get("stem", False),
        }
        self._docs: Dict[str, dict] = {}  # id -> {"tokens": {field: [...]}, "tf": {field: Counter}}
        self._postings = {f: defaultdict(set) for f in FIELDS}
        self._total_len = {f: 0 for f in FIELDS}

    @property
    def size(self) -> int:
        return len(self._docs)

    def add(self, doc: dict) -> None:
        doc_id = doc["id"]
        if doc_id in self._docs:
            raise Exception(f"duplicate document id: {doc_id}")
        tokens = {
            "title": tokenize(doc.get("title") or "", self._tok_opts),
            "text": tokenize(doc["text"], self._tok_opts),
        }
        tf = {f: Counter(tokens[f]) for f in FIELDS}
        for f in FIELDS:
            self._total_len[f] += len(tokens[f])
            for term in tf[f]:
                self._postings[f][term].add(doc_id)
        self._docs[doc_id] = {"tokens": tokens, "tf": tf}

    def remove(self, id: str) -> bool:
        stored = self._docs.pop(id, None)
        if stored is None:
            return False
        for f in FIELDS:
            self._total_len[f] -= len(stored["tokens"][f])
            for term in stored["tf"][f]:
                ids = self._postings[f][term]
                ids.discard(id)
                if not ids:
                    del self._postings[f][term]
        return True

    def update(self, doc: dict) -> None:
        self.remove(doc["id"])
        self.add(doc)

    def search(self, query: str, k: int = 10) -> List[dict]:
        if not isinstance(k, int) or isinstance(k, bool) or k < 1:
            raise ValueError("k must be a positive integer")
        terms = list(dict.fromkeys(tokenize(query, self._tok_opts)))
        n = len(self._docs)
        if not terms or n == 0:
            return []

        scores: Dict[str, float] = defaultdict(float)
        for f in FIELDS:
            w = self._weights[f]
            if w == 0 or self._total_len[f] == 0:
                continue
            avgdl = self._total_len[f] / n
            for term in terms:
                ids = self._postings[f].get(term)
                if not ids:
                    continue
                df = len(ids)
                idf = math.log(1 + (n - df + 0.5) / (df + 0.5))
                for doc_id in ids:
                    d = self._docs[doc_id]
                    tf = d["tf"][f][term]
                    dl = len(d["tokens"][f])
                    norm = tf + self._k1 * (1 - self._b + self._b * dl / avgdl)
                    scores[doc_id] += w * idf * tf * (self._k1 + 1) / norm

        if self._phrase_boost > 0:
            phrases = [tokenize(m, self._tok_opts) for m in re.findall(r'"([^"]*)"', query)]
            for phrase in filter(None, phrases):
                for doc_id in scores:
                    toks = self._docs[doc_id]["tokens"]
                    if any(_contains_phrase(toks[f], phrase) for f in FIELDS):
                        scores[doc_id] += self._phrase_boost

        hits = [{"id": i, "score": s} for i, s in scores.items() if s > 0]
        hits.sort(key=lambda h: (-h["score"], h["id"]))
        return hits[:k]
