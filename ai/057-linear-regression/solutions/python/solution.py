# L1: closed-form least squares: slope = Sxy / Sxx, intercept = mean(y) - slope * mean(x);
#     MSE and R^2 = 1 - SS_res / SS_tot.
# L2: batch gradient descent on MSE over standardised features (training-set mean/std,
#     std 0 treated as 1); weights and bias are mapped back to the original feature scale.
# L3: ridge adds 2 * lambda * w to the weight gradient (bias not penalised); early stopping
#     tracks validation MSE, stops after `patience` epochs without a minDelta improvement,
#     and restores the best epoch's weights.


def _check_pair(a, b):
    if len(a) != len(b):
        raise ValueError("length mismatch: %d vs %d" % (len(a), len(b)))


def fit_simple(xs, ys):
    _check_pair(xs, ys)
    if len(xs) < 2:
        raise ValueError("need at least 2 points")
    n = len(xs)
    mx = sum(xs) / n
    my = sum(ys) / n
    sxy = sum((x - mx) * (y - my) for x, y in zip(xs, ys))
    sxx = sum((x - mx) ** 2 for x in xs)
    if sxx == 0:
        raise ValueError("all x values are equal: the slope is undefined")
    slope = sxy / sxx
    return {"slope": slope, "intercept": my - slope * mx}


def mse(y_true, y_pred):
    _check_pair(y_true, y_pred)
    if not y_true:
        raise ValueError("empty input")
    return sum((p - y) ** 2 for y, p in zip(y_true, y_pred)) / len(y_true)


def r2_score(y_true, y_pred):
    _check_pair(y_true, y_pred)
    if not y_true:
        raise ValueError("empty input")
    mean = sum(y_true) / len(y_true)
    ss_res = sum((y - p) ** 2 for y, p in zip(y_true, y_pred))
    ss_tot = sum((y - mean) ** 2 for y in y_true)
    if ss_tot == 0:
        return 1 if ss_res == 0 else 0
    return 1 - ss_res / ss_tot


class LinearRegression:
    def __init__(self, opts):
        self._lr = opts["learningRate"]
        self._epochs = opts["epochs"]
        self._normalize = opts.get("normalize", True)
        self._l2 = opts.get("l2", 0)
        self._patience = opts.get("patience", math.inf)
        self._min_delta = opts.get("minDelta", 0)
        if not (self._lr > 0):
            raise ValueError("learningRate must be > 0")
        if self._epochs != int(self._epochs) or self._epochs < 1:
            raise ValueError("epochs must be an integer >= 1")
        if not (self._l2 >= 0):
            raise ValueError("l2 must be >= 0")
        self._w = []  # in normalised space
        self._b = 0.0
        self._means = []
        self._stds = []
        self._loss = []
        self._val_loss = []
        self._best_epoch = -1
        self._fitted = False

    def _scale(self, row):
        return [(v - m) / s for v, m, s in zip(row, self._means, self._stds)]

    def _dot(self, row):
        return self._b + sum(w * x for w, x in zip(self._w, row))

    def fit(self, x, y, validation=None):
        if len(x) != len(y):
            raise ValueError("length mismatch: %d rows vs %d targets" % (len(x), len(y)))
        if not x:
            raise ValueError("empty training set")
        d = len(x[0])
        if any(len(r) != d for r in x):
            raise ValueError("rows have different feature counts")

        # Standardisation statistics come from the TRAINING data only.
        self._means = [0.0] * d
        self._stds = [1.0] * d
        if self._normalize:
            for j in range(d):
                col = [r[j] for r in x]
                m = sum(col) / len(col)
                sd = math.sqrt(sum((v - m) ** 2 for v in col) / len(col))
                self._means[j] = m
                self._stds[j] = sd if sd != 0 else 1.0  # constant column: avoid dividing by zero
        xn = [self._scale(r) for r in x]
        vn = [self._scale(r) for r in validation["X"]] if validation else None

        n = len(x)
        self._w = [0.0] * d
        self._b = 0.0
        self._loss = []
        self._val_loss = []
        self._best_epoch = -1
        best_loss, best_w, best_b = math.inf, self._w, self._b

        for epoch in range(int(self._epochs)):
            err = [self._dot(r) - t for r, t in zip(xn, y)]
            gw = [0.0] * d
            gb = 0.0
            for r, e in zip(xn, err):
                for j in range(d):
                    gw[j] += (2 / n) * e * r[j]
                gb += (2 / n) * e
            self._w = [w - self._lr * (g + 2 * self._l2 * w) for w, g in zip(self._w, gw)]
            self._b -= self._lr * gb

            try:
                self._loss.append(mse(y, [self._dot(r) for r in xn]))
            except OverflowError:
                self._loss.append(math.inf)  # diverged

            if vn is not None:
                v = mse(validation["y"], [self._dot(r) for r in vn])
                self._val_loss.append(v)
                if v < best_loss - self._min_delta:
                    best_loss, best_w, best_b = v, list(self._w), self._b
                    self._best_epoch = epoch
                elif epoch - self._best_epoch >= self._patience:
                    break

        if validation and self._best_epoch >= 0:
            self._w, self._b = best_w, best_b  # restore the weights from the best validation epoch
        self._fitted = True
        return self

    def predict(self, x):
        if not self._fitted:
            raise RuntimeError("model is not fitted")
        out = []
        for r in x:
            if len(r) != len(self._w):
                raise ValueError("expected %d features, got %d" % (len(self._w), len(r)))
            out.append(self._dot(self._scale(r)))
        return out

    @property
    def weights(self):
        """Weights in the ORIGINAL feature scale."""
        return [w / s for w, s in zip(self._w, self._stds)]

    @property
    def bias(self):
        return self._b - sum(w * m / s for w, m, s in zip(self._w, self._means, self._stds))

    @property
    def loss_history(self):
        return list(self._loss)

    @property
    def val_loss_history(self):
        return list(self._val_loss)

    @property
    def best_epoch(self):
        return self._best_epoch

    @property
    def epochs_run(self):
        return len(self._loss)
