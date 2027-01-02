# L1: stable sigmoid (never exp of a large positive number); clamped binary cross-entropy;
#     full-batch gradient descent where d(BCE)/d(logit) = p - y.
# L2: L2 penalty adds lambda * w to the weight gradient (bias not penalised); predict uses
#     p >= threshold; accuracy / precision / recall / F1 from TP, FP, FN counts.
# L3: softmax regression: one weight row per class, stable softmax (subtract the max logit),
#     the same "p - onehot(y)" gradient, and cross-entropy loss per epoch.

EPS = 1e-15


def sigmoid(x):
    if x >= 0:
        return 1 / (1 + math.exp(-x))
    e = math.exp(x)
    return e / (1 + e)


def log_loss(y_true, probs):
    if len(y_true) != len(probs):
        raise ValueError("length mismatch")
    if not y_true:
        raise ValueError("empty input")
    total = 0.0
    for y, p in zip(y_true, probs):
        p = min(1 - EPS, max(EPS, p))  # clamp so log(0) never happens
        total += -math.log(p) if y == 1 else -math.log(1 - p)
    return total / len(y_true)


def _validate(opts):
    if not (opts["learningRate"] > 0):
        raise ValueError("learningRate must be > 0")
    epochs = opts["epochs"]
    if epochs != int(epochs) or epochs < 1:
        raise ValueError("epochs must be an integer >= 1")
    if not (opts.get("l2", 0) >= 0):
        raise ValueError("l2 must be >= 0")


def _check_x(x, n):
    if not x:
        raise ValueError("empty training set")
    if len(x) != n:
        raise ValueError("length mismatch: %d rows vs %d labels" % (len(x), n))
    d = len(x[0])
    if any(len(r) != d for r in x):
        raise ValueError("rows have different feature counts")
    return d


class LogisticRegression:
    def __init__(self, opts):
        _validate(opts)
        self._lr = opts["learningRate"]
        self._epochs = int(opts["epochs"])
        self._l2 = opts.get("l2", 0)
        self._w = []
        self._b = 0.0
        self._loss = []
        self._fitted = False

    def _proba(self, row):
        return sigmoid(self._b + sum(w * v for w, v in zip(self._w, row)))

    def fit(self, x, y):
        d = _check_x(x, len(y))
        for v in y:
            if v not in (0, 1):
                raise ValueError("labels must be 0 or 1, got %s" % v)
        n = len(x)
        self._w = [0.0] * d
        self._b = 0.0
        self._loss = []
        for _ in range(self._epochs):
            gw = [0.0] * d
            gb = 0.0
            for row, target in zip(x, y):
                err = self._proba(row) - target  # d(BCE)/d(logit) = p - y
                for j in range(d):
                    gw[j] += err * row[j] / n
                gb += err / n
            self._w = [w - self._lr * (g + self._l2 * w) for w, g in zip(self._w, gw)]
            self._b -= self._lr * gb
            self._loss.append(log_loss(y, [self._proba(r) for r in x]))
        self._fitted = True
        return self

    def predict_proba(self, x):
        if not self._fitted:
            raise RuntimeError("model is not fitted")
        out = []
        for row in x:
            if len(row) != len(self._w):
                raise ValueError("expected %d features" % len(self._w))
            out.append(self._proba(row))
        return out

    def predict(self, x, threshold=0.5):
        return [1 if p >= threshold else 0 for p in self.predict_proba(x)]

    @property
    def weights(self):
        return list(self._w)

    @property
    def bias(self):
        return self._b

    @property
    def loss_history(self):
        return list(self._loss)


def binary_metrics(y_true, y_pred):
    if len(y_true) != len(y_pred):
        raise ValueError("length mismatch")
    if not y_true:
        raise ValueError("empty input")
    tp = fp = fn = ok = 0
    for t, p in zip(y_true, y_pred):
        ok += t == p
        if p == 1 and t == 1:
            tp += 1
        elif p == 1:
            fp += 1
        elif t == 1:
            fn += 1
    precision = tp / (tp + fp) if tp + fp else 0
    recall = tp / (tp + fn) if tp + fn else 0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0
    return {"accuracy": ok / len(y_true), "precision": precision, "recall": recall, "f1": f1}


def _softmax(z):
    m = max(z)
    e = [math.exp(v - m) for v in z]
    s = sum(e)
    return [v / s for v in e]


class SoftmaxRegression:
    def __init__(self, opts):
        _validate(opts)
        self._lr = opts["learningRate"]
        self._epochs = int(opts["epochs"])
        self._l2 = opts.get("l2", 0)
        self._w = []  # classes x features
        self._b = []
        self._loss = []
        self._fitted = False

    def _proba(self, row):
        return _softmax([b + sum(w * v for w, v in zip(ws, row)) for ws, b in zip(self._w, self._b)])

    def fit(self, x, y, num_classes=None):
        d = _check_x(x, len(y))
        k = num_classes if num_classes is not None else max(y) + 1
        if k != int(k) or k < 2:
            raise ValueError("need at least 2 classes")
        k = int(k)
        for v in y:
            if v != int(v) or not 0 <= v < k:
                raise ValueError("label %s out of range" % v)
        labels = [int(v) for v in y]

        n = len(x)
        self._w = [[0.0] * d for _ in range(k)]
        self._b = [0.0] * k
        self._loss = []
        for _ in range(self._epochs):
            gw = [[0.0] * d for _ in range(k)]
            gb = [0.0] * k
            for row, label in zip(x, labels):
                p = self._proba(row)
                for c in range(k):
                    err = p[c] - (1 if label == c else 0)  # same "p - y" shape as the binary case
                    for j in range(d):
                        gw[c][j] += err * row[j] / n
                    gb[c] += err / n
            for c in range(k):
                self._w[c] = [w - self._lr * (g + self._l2 * w) for w, g in zip(self._w[c], gw[c])]
                self._b[c] -= self._lr * gb[c]
            loss = -sum(math.log(max(EPS, self._proba(row)[label])) for row, label in zip(x, labels))
            self._loss.append(loss / n)
        self._fitted = True
        return self

    def predict_proba(self, x):
        if not self._fitted:
            raise RuntimeError("model is not fitted")
        out = []
        for row in x:
            if len(row) != len(self._w[0]):
                raise ValueError("wrong number of features")
            out.append(self._proba(row))
        return out

    def predict(self, x):
        return [p.index(max(p)) for p in self.predict_proba(x)]

    @property
    def weights(self):
        """One weight row per class: weights[c][j]."""
        return [list(r) for r in self._w]

    @property
    def biases(self):
        return list(self._b)

    @property
    def loss_history(self):
        return list(self._loss)
