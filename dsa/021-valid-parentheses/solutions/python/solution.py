# L1/L2: stack of openers; each closer must match the top -- O(n).
# L2 first error: stack of opener indices, to report where an unclosed opener is -- O(n).
# L3: mark unmatched ')' while scanning and the leftover '(' at the end, drop them -- O(n).

PAIRS = {")": "(", "]": "[", "}": "{"}
OPENERS = set(PAIRS.values())


def is_valid(s: str) -> bool:
    if len(s) % 2:
        return False  # odd length can never balance
    stack = []
    for ch in s:
        if ch in OPENERS:
            stack.append(ch)
        elif not stack or stack.pop() != PAIRS.get(ch):
            return False
    return not stack


def first_error(s: str) -> int:
    stack = []
    for i, ch in enumerate(s):
        if ch in OPENERS:
            stack.append(i)
        elif ch in PAIRS:
            if not stack or s[stack.pop()] != PAIRS[ch]:
                return i
    return stack[0] if stack else -1


def min_remove_to_make_valid(s: str) -> str:
    remove = set()
    open_at = []
    for i, ch in enumerate(s):
        if ch == "(":
            open_at.append(i)
        elif ch == ")":
            if open_at:
                open_at.pop()
            else:
                remove.add(i)  # a ')' with nothing to match
    remove.update(open_at)     # '(' never closed
    return "".join(ch for i, ch in enumerate(s) if i not in remove)
