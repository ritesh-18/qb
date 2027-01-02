# Backtracking over the keypad letters, one digit per level.
# L1 letter_combinations: O(4^n * n) time, O(n) recursion depth.
# L2 count_letter_combinations: O(n) product of group sizes. letter_combination_at: O(n), read k as a
#    mixed-radix number (last digit changes fastest, like an odometer).
# L3 valid_words: trie of same-length dictionary words walked together with the keypad letters,
#    so a missing child prunes the whole subtree. O(total dictionary chars + trie nodes * 4).

KEYPAD = {
    '2': 'abc',
    '3': 'def',
    '4': 'ghi',
    '5': 'jkl',
    '6': 'mno',
    '7': 'pqrs',
    '8': 'tuv',
    '9': 'wxyz',
}


def _letters_for(digits: str) -> List[str]:
    groups = []
    for d in digits:
        if d not in KEYPAD:
            raise ValueError(f'invalid digit: {d!r}')
        groups.append(KEYPAD[d])
    return groups


def letter_combinations(digits: str) -> List[str]:
    groups = _letters_for(digits)
    if not groups:
        return []
    out = []
    buf = []

    def go(i: int) -> None:
        if i == len(groups):
            out.append(''.join(buf))
            return
        for ch in groups[i]:
            buf.append(ch)
            go(i + 1)
            buf.pop()

    go(0)
    return out


def count_letter_combinations(digits: str) -> int:
    groups = _letters_for(digits)
    if not groups:
        return 0
    return math.prod(len(g) for g in groups)


def letter_combination_at(digits: str, k: float) -> str:
    groups = _letters_for(digits)
    total = count_letter_combinations(digits)
    if isinstance(k, bool) or not isinstance(k, (int, float)) or k != int(k) or not 0 <= k < total:
        raise ValueError(f'k must be an integer in [0, {total})')
    k = int(k)
    out = [''] * len(groups)
    for i in range(len(groups) - 1, -1, -1):
        g = groups[i]
        k, rem = divmod(k, len(g))
        out[i] = g[rem]
    return ''.join(out)


def valid_words(digits: str, dictionary: List[str]) -> List[str]:
    groups = _letters_for(digits)
    if not groups:
        return []

    # Trie of only the words with the right length. A node is a dict; the '$' key marks a word end.
    root: dict = {}
    for w in dictionary:
        if len(w) != len(groups):
            continue
        node = root
        for ch in w:
            node = node.setdefault(ch, {})
        node['$'] = w

    found = []

    def go(node: dict, i: int) -> None:
        if i == len(groups):
            if '$' in node:
                found.append(node['$'])
            return
        for ch in groups[i]:
            nxt = node.get(ch)
            if nxt is not None:
                go(nxt, i + 1)

    go(root, 0)
    return found  # already sorted and unique: letters are tried in order, one word per leaf
