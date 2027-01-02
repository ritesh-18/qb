# L1/L2: queue from two stacks (inbox, outbox); items move to the outbox only when it is
#        empty, so each item moves once -- amortised O(1) per operation.
# L3: stack from one FIFO queue (only append / popleft / front / len are used): rotate after
#     each push so the newest item is at the front -- push O(n), the rest O(1).


class MyQueue:
    def __init__(self):
        self._inbox = []   # new items go here
        self._outbox = []  # oldest item on top

    def push(self, x: Any) -> None:
        self._inbox.append(x)

    def _shift(self) -> None:
        if not self._outbox:
            while self._inbox:
                self._outbox.append(self._inbox.pop())

    def pop(self) -> Any:
        if self.empty():
            raise ValueError("pop from empty queue")
        self._shift()
        return self._outbox.pop()

    def peek(self) -> int:
        if self.empty():
            raise ValueError("peek of empty queue")
        self._shift()
        return self._outbox[-1]

    def empty(self) -> bool:
        return not self._inbox and not self._outbox

    @property
    def size(self) -> int:
        return len(self._inbox) + len(self._outbox)


class MyStack:
    def __init__(self):
        self._q = deque()  # used strictly as a FIFO queue

    def push(self, x: Any) -> None:
        self._q.append(x)
        for _ in range(len(self._q) - 1):
            self._q.append(self._q.popleft())

    def pop(self) -> Any:
        if not self._q:
            raise ValueError("pop from empty stack")
        return self._q.popleft()

    def top(self) -> Any:
        if not self._q:
            raise ValueError("top of empty stack")
        return self._q[0]

    def empty(self) -> bool:
        return not self._q

    @property
    def size(self) -> int:
        return len(self._q)
