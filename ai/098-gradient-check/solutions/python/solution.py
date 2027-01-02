# L1: micrograd-style scalar Value: each op builds a node remembering its children and a
#     closure that pushes out.grad into them with += (so reused nodes accumulate).
# L2: more ops (neg/sub/div are built from mul/add/pow); backward() runs the closures in
#     reverse topological order, found with an iterative DFS so deep chains don't overflow.
# L3: central-difference numerical gradient, symmetric relative error, and grad_check
#     comparing the analytic gradients from backward() with the numeric ones.


def _lift(x):
    return x if isinstance(x, Value) else Value(x)


class Value:  # L1, L2, L3
    def __init__(self, data, prev=None, op=''):
        self.data = data
        self.grad = 0
        self.op = op
        self.prev = list(prev) if prev else []
        self._backward = lambda: None

    # ---------- L1 ----------

    def add(self, other):
        o = _lift(other)
        out = Value(self.data + o.data, [self, o], '+')

        def step():
            self.grad += out.grad  # += so a node used twice gets both contributions
            o.grad += out.grad

        out._backward = step
        return out

    def mul(self, other):
        o = _lift(other)
        out = Value(self.data * o.data, [self, o], '*')

        def step():
            self.grad += o.data * out.grad
            o.grad += self.data * out.grad

        out._backward = step
        return out

    def backward(self):
        order = self.topo()
        self.grad = 1
        for v in reversed(order):
            v._backward()

    # ---------- L2 ----------

    def neg(self):
        return self.mul(-1)

    def sub(self, other):
        return self.add(_lift(other).neg())

    def pow(self, n):
        if isinstance(n, float) and n.is_integer():
            n = int(n)
        out = Value(self.data ** n, [self], f'**{n}')

        def step():
            self.grad += n * self.data ** (n - 1) * out.grad

        out._backward = step
        return out

    def div(self, other):
        return self.mul(_lift(other).pow(-1))

    def exp(self):
        e = math.exp(self.data)
        out = Value(e, [self], 'exp')

        def step():
            self.grad += e * out.grad

        out._backward = step
        return out

    def tanh(self):
        t = math.tanh(self.data)
        out = Value(t, [self], 'tanh')

        def step():
            self.grad += (1 - t * t) * out.grad

        out._backward = step
        return out

    def relu(self):
        out = Value(self.data if self.data > 0 else 0, [self], 'relu')

        def step():
            self.grad += (1 if self.data > 0 else 0) * out.grad  # gradient at exactly 0 is 0

        out._backward = step
        return out

    def topo(self):
        """Every reachable node, children before parents, each once (iterative DFS)."""
        order, seen = [], set()
        stack = [(self, False)]
        while stack:
            v, expanded = stack.pop()
            if expanded:
                order.append(v)
                continue
            if id(v) in seen:
                continue
            seen.add(id(v))
            stack.append((v, True))
            for child in reversed(v.prev):
                if id(child) not in seen:
                    stack.append((child, False))
        return order

    def zero_grad(self):
        for v in self.topo():
            v.grad = 0


# ---------- L3 ----------

def numerical_gradient(f, xs, eps=1e-5):
    if not eps > 0:
        raise ValueError('eps must be > 0')
    grads = []
    for i in range(len(xs)):
        plus, minus = list(xs), list(xs)
        plus[i] += eps
        minus[i] -= eps
        grads.append((f(plus) - f(minus)) / (2 * eps))  # central difference: error is O(eps²)
    return grads


def relative_error(a, b):
    denom = abs(a) + abs(b)
    return 0 if denom == 0 else abs(a - b) / max(denom, 1e-12)


def grad_check(build, xs, opts=None):
    opts = opts or {}
    eps = opts.get('eps')
    eps = 1e-5 if eps is None else eps
    tol = opts.get('tol')
    tol = 1e-6 if tol is None else tol
    if not xs:
        raise ValueError('need at least one input')
    leaves = [Value(x) for x in xs]
    build(leaves).backward()
    analytic = [v.grad for v in leaves]
    numeric = numerical_gradient(lambda p: build([Value(x) for x in p]).data, xs, eps)
    max_rel_error = max(relative_error(a, n) for a, n in zip(analytic, numeric))
    return {'ok': max_rel_error <= tol, 'maxRelError': max_rel_error, 'analytic': analytic, 'numeric': numeric}
