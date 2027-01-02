# L1 + L2: suffix DP, ok[i] = s[i:] splits into words; at each position try only the distinct
#          word lengths (at most L of them); O(n * L) lookups, O(n) space.
# L3: the same table prunes dead ends; then build sentence lists bottom-up (no recursion) for
#     positions reachable from the start that can also reach the end, and sort.


def _prepare(words):
    dict_ = {w for w in words if w}  # the empty word never helps
    lengths = sorted({len(w) for w in dict_})
    return dict_, lengths


def _suffix_table(s, dict_, lengths):
    n = len(s)
    ok = [False] * (n + 1)
    ok[n] = True
    for i in range(n - 1, -1, -1):
        for k in lengths:
            j = i + k
            if j > n:
                break
            if ok[j] and s[i:j] in dict_:
                ok[i] = True
                break
    return ok


def word_break(s: str, words: List[str]) -> bool:
    dict_, lengths = _prepare(words)
    return _suffix_table(s, dict_, lengths)[0]


def word_break_all(s: str, words: List[str]) -> List[str]:
    dict_, lengths = _prepare(words)
    ok = _suffix_table(s, dict_, lengths)
    if not ok[0]:
        return []
    n = len(s)

    # next_[i] = ends j of dictionary words s[i:j] that keep a valid split going.
    next_ = [[] for _ in range(n + 1)]
    reach = [False] * (n + 1)
    reach[0] = True
    for i in range(n):
        if not (reach[i] and ok[i]):
            continue
        for k in lengths:
            j = i + k
            if j > n:
                break
            if ok[j] and s[i:j] in dict_:
                next_[i].append(j)
                reach[j] = True

    sentences = [None] * (n + 1)
    sentences[n] = [""]
    for i in range(n - 1, -1, -1):
        if not next_[i]:
            continue
        out = []
        for j in next_[i]:
            word = s[i:j]
            out.extend(word + " " + rest if rest else word for rest in sentences[j])
        sentences[i] = out
    return sorted(sentences[0])
