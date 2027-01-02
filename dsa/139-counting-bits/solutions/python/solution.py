# L1: DP, bits[i] = bits[i >> 1] + (i & 1), O(n) time and space.
# L2: per bit position, count full cycles of 2^(b+1) plus the partial cycle,
#     O(log n) time, O(1) space.
# L3: per bit, k ones among n numbers give k * (n - k) differing pairs,
#     O(30 * n) time, O(1) space.


def _check_int(n, hi, message):
    if (
        isinstance(n, bool)
        or not isinstance(n, (int, float))
        or n != int(n)
        or not 0 <= n <= hi
    ):
        raise ValueError(message)
    return int(n)


def count_bits(n: float) -> List[int]:
    n = _check_int(n, 10_000_000, "n must be an integer from 0 to 10^7")
    ans = [0] * (n + 1)
    for i in range(1, n + 1):
        ans[i] = ans[i >> 1] + (i & 1)
    return ans


def total_set_bits(n: float) -> int:
    n = _check_int(n, 2**40, "n must be an integer from 0 to 2^40")
    count = n + 1  # numbers in 0..n
    total = 0
    half = 1
    while half <= n:
        # bit b: 2^b zeros then 2^b ones, repeating every 2^(b+1) numbers
        full, rest = divmod(count, 2 * half)
        total += full * half + max(0, rest - half)
        half *= 2
    return total


def total_hamming_distance(nums: List[int]) -> int:
    n = len(nums)
    total = 0
    for bit in range(30):  # 10^9 < 2^30
        ones = sum((x >> bit) & 1 for x in nums)
        total += ones * (n - ones)
    return total
