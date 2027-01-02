# L1: multinomial Naive Bayes: per-class document and word counts; Laplace smoothing
#     P(w|c) = (count + alpha) / (total_c + alpha * |V|); predict by the largest joint log score.
# L2: posteriors normalised with log-sum-exp so long documents never underflow;
#     out-of-vocabulary words carry no evidence and are skipped.
# L3: top features rank log P(w|c) - log P(w|rest) (every other class pooled); explain ranks
#     in-text words by count * (log P(w|predicted) - log P(w|runner-up)).
import unicodedata


def _is_word_char(ch):
    return unicodedata.category(ch)[0] in "LMN"  # letters, marks, numbers, any script


def tokenize(text):
    return ["".join(run) for is_word, run in groupby(text.lower(), key=_is_word_char) if is_word]


class NaiveBayes:
    def __init__(self, opts=None):
        alpha = (opts or {}).get("alpha", 1)
        if not (alpha > 0):
            raise ValueError("alpha must be > 0")
        self._alpha = alpha
        self._classes = []
        self._doc_count = {}
        self._word_counts = {}  # class -> Counter of words
        self._total_words = {}  # class -> total tokens
        self._vocab = set()
        self._n_docs = 0

    # ---------- L1 ----------

    def fit(self, docs, labels):
        if len(docs) != len(labels):
            raise ValueError("docs and labels differ in length")
        if not docs:
            raise ValueError("no training documents")
        self._doc_count = Counter(labels)
        self._word_counts = defaultdict(Counter)
        self._total_words = Counter()
        self._vocab = set()
        self._n_docs = len(docs)
        for doc, c in zip(docs, labels):
            tokens = tokenize(doc)
            self._word_counts[c].update(tokens)
            self._total_words[c] += len(tokens)
            self._vocab.update(tokens)
        self._classes = sorted(self._doc_count)
        return self

    @property
    def classes(self):
        return list(self._classes)

    @property
    def vocabulary_size(self):
        return len(self._vocab)

    def prior(self, cls):
        return self._doc_count[self._check_class(cls)] / self._n_docs

    def word_prob(self, word, cls):
        return math.exp(self._log_word_prob(word, cls))

    def predict(self, text):
        scores = self._joint_log(text)
        best = self._classes[0]
        for c in self._classes:
            if scores[c] > scores[best]:  # strict: sorted order wins ties
                best = c
        return best

    # ---------- L2 ----------

    def predict_log_proba(self, text):
        joint = self._joint_log(text)
        # log-sum-exp: normalise without ever leaving log space
        top = max(joint.values())
        log_z = top + math.log(sum(math.exp(v - top) for v in joint.values()))
        return {c: joint[c] - log_z for c in self._classes}

    def predict_proba(self, text):
        return {c: math.exp(v) for c, v in self.predict_log_proba(text).items()}

    # ---------- L3 ----------

    def top_features(self, cls, k):
        self._check_class(cls)
        self._need_two_classes()
        # "rest" pools the counts of every other class, smoothed the same way
        rest_counts = Counter()
        rest_total = 0
        for c in self._classes:
            if c != cls:
                rest_counts.update(self._word_counts[c])
                rest_total += self._total_words[c]
        v = len(self._vocab)

        def score(word):
            rest = math.log((rest_counts[word] + self._alpha) / (rest_total + self._alpha * v))
            return self._log_word_prob(word, cls) - rest

        features = [{"word": w, "score": score(w)} for w in self._vocab]
        features.sort(key=lambda f: (-f["score"], f["word"]))
        return features[:int(k)]

    def explain(self, text, k=5):
        self._need_two_classes()
        joint = self._joint_log(text)
        ranked = sorted(self._classes, key=lambda c: (-joint[c], c))
        predicted, runner_up = ranked[0], ranked[1]
        counts = Counter(w for w in tokenize(text) if w in self._vocab)
        contributions = [
            {"word": w, "count": n,
             "contribution": n * (self._log_word_prob(w, predicted) - self._log_word_prob(w, runner_up))}
            for w, n in counts.items()
        ]
        contributions.sort(key=lambda c: (-c["contribution"], c["word"]))
        return {"predicted": predicted, "runnerUp": runner_up, "contributions": contributions[:int(k)]}

    # ---------- helpers ----------

    def _log_word_prob(self, word, cls):
        self._check_class(cls)
        count = self._word_counts[cls][word]
        return math.log((count + self._alpha) / (self._total_words[cls] + self._alpha * len(self._vocab)))

    def _joint_log(self, text):
        """log P(c) + sum of log P(w|c) over in-vocabulary tokens."""
        if not self._classes:
            raise RuntimeError("model is not fitted")
        tokens = [w for w in tokenize(text) if w in self._vocab]
        return {c: math.log(self.prior(c)) + sum(self._log_word_prob(w, c) for w in tokens)
                for c in self._classes}

    def _check_class(self, cls):
        if cls not in self._doc_count:
            raise ValueError("unknown class %s" % cls)
        return cls

    def _need_two_classes(self):
        if len(self._classes) < 2:
            raise RuntimeError("need at least 2 classes")
