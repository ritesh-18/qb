# L1/L2: a parallel stack of running minimums -- every operation O(1).
# L3: a queue from two min-stacks (back for enqueue, front refilled in reverse) -- amortised O(1).


class MinStack:
    def __init__(self):
        self._values = []
        self._mins = []  # _mins[i] = min(_values[0..i])

    def push(self, x: int) -> None:
        self._mins.append(x if not self._mins else min(x, self._mins[-1]))
        self._values.append(x)

    def pop(self) -> int:
        if not self._values:
            raise ValueError("pop from empty stack")
        self._mins.pop()
        return self._values.pop()

    def top(self) -> int:
        if not self._values:
            raise ValueError("top of empty stack")
        return self._values[-1]

    def get_min(self) -> int:
        if not self._mins:
            raise ValueError("getMin of empty stack")
        return self._mins[-1]

    @property
    def size(self) -> int:
        return len(self._values)


class MinQueue:
    def __init__(self):
        self._back = MinStack()
        self._front = MinStack()

    def enqueue(self, x: int) -> None:
        self._back.push(x)

    def _refill(self) -> None:
        if self._front.size == 0:
            while self._back.size:
                self._front.push(self._back.pop())

    def dequeue(self) -> int:
        if self.size == 0:
            raise ValueError("dequeue from empty queue")
        self._refill()
        return self._front.pop()

    def front(self) -> int:
        if self.size == 0:
            raise ValueError("front of empty queue")
        self._refill()
        return self._front.top()

    def get_min(self) -> int:
        if self.size == 0:
            raise ValueError("getMin of empty queue")
        if self._back.size == 0:
            return self._front.get_min()
        if self._front.size == 0:
            return self._back.get_min()
        return min(self._back.get_min(), self._front.get_min())

    @property
    def size(self) -> int:
        return self._back.size + self._front.size
