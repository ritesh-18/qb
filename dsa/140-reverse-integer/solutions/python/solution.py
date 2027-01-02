# L1: pop digits off the magnitude and push them onto the result, checking the
#     32-bit bound before each push, O(log |x|) time, O(1) space.
# L2: the same loop with 64-bit bounds, O(log |x|) time, O(1) space.
# L3: reverse only the lower half of the digits and compare with the upper half,
#     O(log x) time, O(1) space.

INT_MIN, INT_MAX = -(2**31), 2**31 - 1
LONG_MIN, LONG_MAX = -(2**63), 2**63 - 1


def _is_int(x):
    return not isinstance(x, bool) and isinstance(x, (int, float)) and x == int(x)


def _check_int32(x):
    if not _is_int(x) or not INT_MIN <= x <= INT_MAX:
        raise ValueError("x must be a 32-bit signed integer")
    return int(x)


def _reverse(x, lo, hi):
    """Reverse the digits of x; 0 if the result falls outside [lo, hi]."""
    sign = -1 if x < 0 else 1
    limit = hi if sign > 0 else -lo  # largest allowed magnitude
    x = abs(x)
    result = 0
    while x:
        x, digit = divmod(x, 10)
        if result > (limit - digit) // 10:  # result * 10 + digit would exceed limit
            return 0
        result = result * 10 + digit
    return sign * result


def reverse_integer(x: float) -> int:
    return _reverse(_check_int32(x), INT_MIN, INT_MAX)


def reverse_integer64(x: int) -> int:
    if not _is_int(x) or not LONG_MIN <= x <= LONG_MAX:
        raise ValueError("x must be a signed 64-bit integer")
    return _reverse(int(x), LONG_MIN, LONG_MAX)


def is_palindrome_number(x: float) -> bool:
    x = _check_int32(x)
    if x < 0 or (x != 0 and x % 10 == 0):  # a trailing zero would need a leading zero
        return False
    half = 0
    while x > half:
        x, digit = divmod(x, 10)
        half = half * 10 + digit
    # even digit count: x == half; odd: the middle digit is half's last digit
    return x == half or x == half // 10
