# L1/L2: sliding window holding at most k zeros; leftmost longest -- O(n).
# L3 flips: the zeros inside that window -- O(n).
# L3 stream: keep only the positions of the latest k + 1 zeros -- push O(1), O(k) memory.


def _check_k(k) -> None:
    if not float(k).is_integer() or k < 0:
        raise ValueError("k must be a non-negative integer")


def _best_window(nums: List[int], k: int) -> Tuple[int, int]:
    left = zeros = best_start = best_len = 0
    for right, bit in enumerate(nums):
        if bit == 0:
            zeros += 1
        while zeros > k:
            if nums[left] == 0:
                zeros -= 1
            left += 1
        if right - left + 1 > best_len:
            best_start, best_len = left, right - left + 1
    return best_start, best_len


def longest_ones(nums: List[int], k: float) -> int:
    _check_k(k)
    return _best_window(nums, k)[1]


def best_flips(nums: List[int], k: int) -> List[int]:
    _check_k(k)
    start, length = _best_window(nums, k)
    return [i for i in range(start, start + length) if nums[i] == 0]


class OnesStream:
    def __init__(self, k: int):
        _check_k(k)
        self.k = int(k)
        self.zeros = deque()  # positions of the most recent zeros, at most k
        self.count = 0        # bits seen so far
        self.left = 0         # start of the current window
        self.best = 0

    def push(self, bit: int) -> int:
        if bit not in (0, 1) or isinstance(bit, bool):
            raise ValueError("bit must be 0 or 1")
        pos = self.count
        self.count += 1
        if bit == 0:
            self.zeros.append(pos)
            if len(self.zeros) > self.k:
                # too many zeros: the window must start after the oldest one
                self.left = self.zeros.popleft() + 1
        self.best = max(self.best, pos - self.left + 1)
        return self.best
