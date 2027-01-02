# L1: tokens are runs of letters/marks/digits (any script), lowercased; fit collects the
#     sorted vocabulary; transform_counts gives a sparse vector sorted by index.
# L2: smooth idf = ln((1 + n) / (1 + df)) + 1; tf (or 1 + ln tf) times idf, optionally
#     l2-normalised; cosine similarity by a merge walk over the two sorted index lists.
# L3: word n-grams for every n in ngramRange; terms filtered by minDf, maxDf (fraction of
#     documents) and maxFeatures (most frequent across the corpus, ties alphabetical).
import unicodedata


def _is_word_char(ch):
    return unicodedata.category(ch)[0] in "LMN"


def tokenize(text):
    return ["".join(run) for is_word, run in groupby(text.lower(), key=_is_word_char) if is_word]


def term_frequencies(text):
    return dict(Counter(tokenize(text)))


class TfidfVectorizer:
    def __init__(self, opts=None):
        opts = opts or {}
        self._norm = opts.get("norm", "l2")
        self._sublinear = opts.get("sublinearTf", False)
        lo, hi = opts.get("ngramRange", [1, 1])
        self._min_df = opts.get("minDf", 1)
        self._max_df = opts.get("maxDf", 1)
        self._max_features = opts.get("maxFeatures", math.inf)
        if lo != int(lo) or hi != int(hi) or lo < 1 or hi < lo:
            raise ValueError("invalid ngramRange")
        if self._min_df != int(self._min_df) or self._min_df < 1:
            raise ValueError("minDf must be an integer >= 1")
        if not (0 < self._max_df <= 1):
            raise ValueError("maxDf must be a fraction in (0, 1]")
        if self._max_features != math.inf and (self._max_features != int(self._max_features) or self._max_features < 1):
            raise ValueError("maxFeatures must be an integer >= 1")
        self._ngrams = (int(lo), int(hi))
        self._vocab = []
        self._index = {}
        self._idfs = []
        self._fitted = False

    def _terms(self, text):
        """Counts of word n-grams for every n in ngramRange, joined with a single space."""
        tokens = tokenize(text)
        lo, hi = self._ngrams
        return Counter(" ".join(tokens[i:i + n]) for n in range(lo, hi + 1) for i in range(len(tokens) - n + 1))

    # ---------- L1 ----------

    def fit(self, docs):
        if not docs:
            raise ValueError("no documents")
        df = Counter()
        total = Counter()
        for doc in docs:
            terms = self._terms(doc)
            df.update(terms.keys())
            total.update(terms)
        n = len(docs)
        kept = [t for t in df if self._min_df <= df[t] <= self._max_df * n]
        if len(kept) > self._max_features:
            kept = sorted(kept, key=lambda t: (-total[t], t))[:int(self._max_features)]
        if not kept:
            raise ValueError("after filtering, no terms remain")
        self._vocab = sorted(kept)
        self._index = {t: i for i, t in enumerate(self._vocab)}
        # Smooth idf (the scikit-learn default): as if one extra document contained every term.
        self._idfs = [math.log((1 + n) / (1 + df[t])) + 1 for t in self._vocab]
        self._fitted = True
        return self

    def _ensure_fitted(self):
        if not self._fitted:
            raise RuntimeError("vectorizer is not fitted")

    @property
    def vocabulary(self):
        self._ensure_fitted()
        return list(self._vocab)

    def index_of(self, term):
        self._ensure_fitted()
        return self._index.get(term, -1)

    def transform_counts(self, doc):
        self._ensure_fitted()
        # terms outside the vocabulary are ignored
        pairs = sorted((self._index[t], c) for t, c in self._terms(doc).items() if t in self._index)
        return {"indices": [i for i, _ in pairs], "values": [c for _, c in pairs]}

    # ---------- L2 ----------

    def idf(self, term):
        i = self.index_of(term)
        if i < 0:
            raise ValueError('unknown term "%s"' % term)
        return self._idfs[i]

    def transform(self, doc):
        counts = self.transform_counts(doc)
        indices = counts["indices"]
        values = [(1 + math.log(tf) if self._sublinear else tf) * self._idfs[i]
                  for i, tf in zip(indices, counts["values"])]
        if self._norm == "l2":
            length = math.sqrt(sum(v * v for v in values))
            if length > 0:
                values = [v / length for v in values]
        return {"indices": indices, "values": values}

    def fit_transform(self, docs):
        self.fit(docs)
        return [self.transform(d) for d in docs]


def cosine_similarity(a, b):
    """Cosine similarity of two sparse vectors with sorted indices; a zero vector gives 0."""
    ai, av, bi, bv = a["indices"], a["values"], b["indices"], b["values"]
    dot = 0.0
    i = j = 0
    # Merge walk over two sorted index lists: O(|a| + |b|).
    while i < len(ai) and j < len(bi):
        if ai[i] == bi[j]:
            dot += av[i] * bv[j]
            i += 1
            j += 1
        elif ai[i] < bi[j]:
            i += 1
        else:
            j += 1
    na = math.sqrt(sum(v * v for v in av))
    nb = math.sqrt(sum(v * v for v in bv))
    return 0 if na == 0 or nb == 0 else dot / (na * nb)
