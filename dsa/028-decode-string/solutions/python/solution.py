# L1/L2: a stack of (text before '[', repeat count); join pieces once -- O(output).
# L2 length: the same stack over lengths only -- O(|s|), no decoding.
# L3: parse into groups with part lengths, then descend: inside a repeated group only
#     k mod (one copy's length) matters -- O(|s|) without building the output.


def decode_string(s: str) -> str:
    stack = []
    current = []  # pieces of the group being built
    num = 0
    for ch in s:
        if ch.isdigit():
            num = num * 10 + int(ch)
        elif ch == "[":
            stack.append((current, num))
            current, num = [], 0
        elif ch == "]":
            before, times = stack.pop()
            before.append("".join(current) * times)
            current = before
        else:
            current.append(ch)
    return "".join(current)


def decoded_length(s: str) -> int:
    stack = []
    length = num = 0
    for ch in s:
        if ch.isdigit():
            num = num * 10 + int(ch)
        elif ch == "[":
            stack.append((length, num))
            length = num = 0
        elif ch == "]":
            before, times = stack.pop()
            length = before + times * length
        else:
            length += 1
    return length


class _Group:
    __slots__ = ("parts", "lens", "length")

    def __init__(self):
        self.parts = []  # each part is a str (literal run) or a (times, _Group) pair
        self.lens = []   # decoded length of each part
        self.length = 0


def _parse(s: str) -> _Group:
    root = group = _Group()
    stack = []
    num = 0
    for ch in s:
        if ch.isdigit():
            num = num * 10 + int(ch)
        elif ch == "[":
            stack.append((group, num))
            group, num = _Group(), 0
        elif ch == "]":
            parent, times = stack.pop()
            parent.parts.append((times, group))
            parent.lens.append(times * group.length)
            parent.length += times * group.length
            group = parent
        else:
            if group.parts and isinstance(group.parts[-1], list):
                group.parts[-1].append(ch)  # extend the current literal run
                group.lens[-1] += 1
            else:
                group.parts.append([ch])
                group.lens.append(1)
            group.length += 1
    return root


def char_at_decoded(s: str, k: float) -> str:
    group = _parse(s)
    if not float(k).is_integer() or k < 0 or k >= group.length:
        raise ValueError(f"index {k} out of range for decoded length {group.length}")
    k = int(k)
    while True:
        i = 0
        while k >= group.lens[i]:
            k -= group.lens[i]
            i += 1
        part = group.parts[i]
        if isinstance(part, list):
            return part[k]
        group = part[1]
        k %= group.length  # every copy is identical
