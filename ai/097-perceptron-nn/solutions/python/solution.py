# L1: perceptron with zero init; predict 1 iff w·x + b > 0; per-sample update
#     w += lr * (y - ŷ) * x, b += lr * (y - ŷ), stopping at the first epoch with no mistakes.
# L2: 2-layer MLP: h = tanh(W1 x + b1), out = sigmoid(W2·h + b2), Xavier-uniform init from the
#     seeded rng. Mean binary cross-entropy; backprop uses dz = (p - y) / N and tanh' = 1 - h².
# L3: mini-batch SGD: each epoch shuffles the index order (Fisher-Yates with the model's rng),
#     steps on consecutive slices of batchSize, then records the full-dataset loss.
import copy

_MASK = 0xFFFFFFFF
_EPS = 1e-12


def _imul(a, b):
    return (a * b) & _MASK


def create_rng(seed):
    """mulberry32: a tiny seeded PRNG returning floats in [0, 1)."""
    state = int(seed) & _MASK

    def rng():
        nonlocal state
        state = (state + 0x6D2B79F5) & _MASK
        t = state
        t = _imul(t ^ (t >> 15), t | 1)
        t ^= (t + _imul(t ^ (t >> 7), t | 61)) & _MASK
        return ((t ^ (t >> 14)) & _MASK) / 4294967296

    return rng


def _is_positive_int(n):
    return isinstance(n, (int, float)) and not isinstance(n, bool) and n >= 1 and float(n).is_integer()


def _check_data(X, y, inputs):
    if len(X) != len(y):
        raise ValueError('X and y must have the same length')
    if not X:
        raise ValueError('no training data')
    if any(len(x) != inputs for x in X):
        raise ValueError(f'expected {inputs} inputs')
    if any(t not in (0, 1) for t in y):
        raise ValueError('labels must be 0 or 1')


def _sigmoid(z):
    return 1 / (1 + math.exp(-z))


# ---------- L1 ----------

class Perceptron:
    def __init__(self, inputs):
        if not _is_positive_int(inputs):
            raise ValueError('inputs must be a positive integer')
        self._inputs = int(inputs)
        self._w = [0] * self._inputs
        self._b = 0

    @property
    def weights(self):
        return list(self._w)

    @property
    def bias(self):
        return self._b

    def predict(self, x):
        if len(x) != self._inputs:
            raise ValueError(f'expected {self._inputs} inputs')
        return 1 if self._b + sum(w * xi for w, xi in zip(self._w, x)) > 0 else 0

    def train(self, X, y, opts=None):
        opts = opts or {}
        epochs = opts.get('epochs')
        epochs = 100 if epochs is None else int(epochs)
        lr = opts.get('lr')
        lr = 1 if lr is None else lr
        _check_data(X, y, self._inputs)
        errors = []
        for epoch in range(1, epochs + 1):
            mistakes = 0
            for x, target in zip(X, y):
                err = target - self.predict(x)
                if err != 0:
                    mistakes += 1
                    self._w = [w + lr * err * xi for w, xi in zip(self._w, x)]
                    self._b += lr * err
            errors.append(mistakes)
            if mistakes == 0:
                return {'converged': True, 'epochs': epoch, 'errors': errors}
        return {'converged': False, 'epochs': epochs, 'errors': errors}


# ---------- L2 / L3 ----------

class MLP:
    def __init__(self, opts):
        inputs, hidden = opts.get('inputs'), opts.get('hidden')
        seed = opts.get('seed')
        seed = 1 if seed is None else seed
        if not _is_positive_int(inputs) or not _is_positive_int(hidden):
            raise ValueError('inputs and hidden must be positive integers')
        self.inputs = int(inputs)
        self.hidden = int(hidden)
        self._rng = create_rng(seed)
        # Xavier/Glorot uniform init; random weights break the symmetry between hidden units.
        lim1 = math.sqrt(6 / (self.inputs + self.hidden))
        lim2 = math.sqrt(6 / (self.hidden + 1))

        def uniform(limit):
            return (self._rng() * 2 - 1) * limit

        self._p = {
            'W1': [[uniform(lim1) for _ in range(self.inputs)] for _ in range(self.hidden)],
            'b1': [0] * self.hidden,
            'W2': [uniform(lim2) for _ in range(self.hidden)],
            'b2': 0,
        }

    def get_params(self):
        return copy.deepcopy(self._p)

    def set_params(self, p):
        self._p = copy.deepcopy(p)

    def _hidden_of(self, x):
        if len(x) != self.inputs:
            raise ValueError(f'expected {self.inputs} inputs')
        p = self._p
        return [math.tanh(b + sum(w * xi for w, xi in zip(row, x))) for row, b in zip(p['W1'], p['b1'])]

    def _output(self, h):
        return _sigmoid(self._p['b2'] + sum(hj * w for hj, w in zip(h, self._p['W2'])))

    def forward(self, x):
        return self._output(self._hidden_of(x))

    def predict(self, x):
        return 1 if self.forward(x) >= 0.5 else 0

    def loss(self, X, y):
        """Mean binary cross-entropy."""
        _check_data(X, y, self.inputs)
        total = 0.0
        for x, t in zip(X, y):
            p = min(1 - _EPS, max(_EPS, self.forward(x)))
            total += -(t * math.log(p) + (1 - t) * math.log(1 - p))
        return total / len(X)

    def gradients(self, X, y):
        """Gradient of the mean loss with respect to every parameter (backpropagation)."""
        _check_data(X, y, self.inputs)
        p = self._p
        g = {
            'W1': [[0.0] * self.inputs for _ in range(self.hidden)],
            'b1': [0.0] * self.hidden,
            'W2': [0.0] * self.hidden,
            'b2': 0.0,
        }
        n = len(X)
        for x, t in zip(X, y):
            h = self._hidden_of(x)
            dz = (self._output(h) - t) / n  # sigmoid + cross-entropy simplify to (p - y)
            g['b2'] += dz
            for j, hj in enumerate(h):
                g['W2'][j] += dz * hj
                dpre = dz * p['W2'][j] * (1 - hj * hj)  # tanh' = 1 - tanh²
                g['b1'][j] += dpre
                for i, xi in enumerate(x):
                    g['W1'][j][i] += dpre * xi
        return g

    def step(self, X, y, lr):
        """One gradient-descent step; returns the batch loss before the update."""
        before = self.loss(X, y)
        g = self.gradients(X, y)
        p = self._p
        p['W1'] = [[w - lr * gw for w, gw in zip(row, grow)] for row, grow in zip(p['W1'], g['W1'])]
        p['b1'] = [b - lr * gb for b, gb in zip(p['b1'], g['b1'])]
        p['W2'] = [w - lr * gw for w, gw in zip(p['W2'], g['W2'])]
        p['b2'] -= lr * g['b2']
        return before

    def train(self, X, y, opts):
        _check_data(X, y, self.inputs)
        epochs, lr = opts.get('epochs'), opts.get('lr')
        batch_size = opts.get('batchSize')
        batch_size = len(X) if batch_size is None else batch_size
        shuffle = opts.get('shuffle')
        shuffle = True if shuffle is None else shuffle
        if not _is_positive_int(batch_size):
            raise ValueError('batchSize must be a positive integer')
        if not _is_positive_int(epochs):
            raise ValueError('epochs must be a positive integer')
        batch_size = int(batch_size)
        order = list(range(len(X)))
        losses = []
        for _ in range(int(epochs)):
            if shuffle:
                for i in range(len(order) - 1, 0, -1):
                    j = math.floor(self._rng() * (i + 1))  # Fisher-Yates with the seeded rng
                    order[i], order[j] = order[j], order[i]
            for s in range(0, len(order), batch_size):
                idx = order[s:s + batch_size]
                self.step([X[i] for i in idx], [y[i] for i in idx], lr)
            losses.append(self.loss(X, y))
        return losses
