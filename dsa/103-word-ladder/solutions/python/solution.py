# L1/L2: BFS over wildcard buckets ("h*t" groups every word that differs at one index),
#        O(N * L^2) time; each bucket is scanned once and then dropped.
# L3: layered BFS recording every shortest-distance parent, then walk the parent DAG back
#     from the end word; O(N * L^2 + number of ladders * ladder length).


def _patterns(word):
    return [word[:i] + "*" + word[i + 1:] for i in range(len(word))]


def _usable_words(begin_word, end_word, word_list):
    n = len(begin_word)
    if len(end_word) != n:
        return None
    words = {w for w in word_list if len(w) == n}
    if end_word not in words:
        return None
    words.add(begin_word)
    return words


def _buckets(words):
    buckets = defaultdict(list)
    for w in words:
        for p in _patterns(w):
            buckets[p].append(w)
    return buckets


def ladder_length(begin_word: str, end_word: str, word_list: List[str]) -> int:
    if begin_word == end_word:
        return 1
    words = _usable_words(begin_word, end_word, word_list)
    if words is None:
        return 0
    buckets = _buckets(words)
    seen = {begin_word}
    frontier = [begin_word]
    steps = 1
    while frontier:
        nxt = []
        for w in frontier:
            for p in _patterns(w):
                for v in buckets.pop(p, ()):  # every word here is now reached; drop the bucket
                    if v == end_word:
                        return steps + 1
                    if v not in seen:
                        seen.add(v)
                        nxt.append(v)
        frontier = nxt
        steps += 1
    return 0


def find_ladders(begin_word: str, end_word: str, word_list: List[str]) -> List[List[str]]:
    if begin_word == end_word:
        return [[begin_word]]
    words = _usable_words(begin_word, end_word, word_list)
    if words is None:
        return []
    buckets = _buckets(words)

    parents = {}
    depth = {begin_word: 0}
    frontier = [begin_word]
    d = 0
    found = False
    while frontier and not found:
        nxt = []
        for w in frontier:
            for p in _patterns(w):
                for v in buckets.get(p, ()):
                    dv = depth.get(v)
                    if dv is None:
                        depth[v] = d + 1
                        parents[v] = [w]
                        nxt.append(v)
                        found = found or v == end_word
                    elif dv == d + 1:
                        parents[v].append(w)  # another shortest way into v
        frontier = nxt
        d += 1
    if not found:
        return []

    # Iterative walk from end_word back to begin_word through the parent lists.
    out = []
    stack = [(end_word, [end_word])]
    while stack:
        w, path = stack.pop()
        if w == begin_word:
            out.append(path[::-1])
            continue
        for p in parents[w]:
            stack.append((p, path + [p]))
    out.sort(key=" ".join)
    return out
