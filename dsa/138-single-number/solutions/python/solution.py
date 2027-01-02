# L1: XOR everything; pairs cancel, O(n) time, O(1) space.
# L2: count each bit mod 3 with two masks (ones, twos), O(n) time, O(1) space.
# L3: XOR gives a ^ b; split by its lowest set bit so a and b land in different
#     groups, then XOR each group, O(n) time, O(1) space.


def single_number(nums: List[int]) -> int:
    if len(nums) == 0:
        raise ValueError("nums must not be empty")
    return reduce(lambda acc, x: acc ^ x, nums, 0)


def single_number_ii(nums: List[int]) -> int:
    if len(nums) == 0:
        raise ValueError("nums must not be empty")
    ones = twos = 0
    for x in nums:
        # per bit, (twos, ones) is the count mod 3: 00 -> 01 -> 10 -> 00
        ones = (ones ^ x) & ~twos
        twos = (twos ^ x) & ~ones
    return ones


def single_number_iii(nums: List[int]) -> List[int]:
    if len(nums) < 2:
        raise ValueError("nums must contain at least two numbers")
    both = reduce(lambda acc, x: acc ^ x, nums, 0)
    low_bit = both & -both  # a bit where a and b differ
    a = b = 0
    for x in nums:
        if x & low_bit:
            a ^= x
        else:
            b ^= x
    return sorted([a, b])
