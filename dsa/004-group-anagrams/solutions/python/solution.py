# L1/L2: group by a 26-count key in an insertion-ordered dict -- O(total letters).
# L3: dict of key -> words; add O(len), remove O(len + group size), anagrams_of O(len + group).


def anagram_key(word: str) -> str:
    counts = [0] * 26
    for ch in word:
        counts[ord(ch) - 97] += 1
    return ",".join(map(str, counts))


def group_anagrams(words: List[str]) -> List[List[str]]:
    groups = {}  # dicts keep insertion order: groups come out in order of first appearance
    for w in words:
        groups.setdefault(anagram_key(w), []).append(w)
    return list(groups.values())


class AnagramIndex:
    def __init__(self):
        self.groups = {}

    def add(self, word: str) -> None:
        self.groups.setdefault(anagram_key(word), []).append(word)

    def remove(self, word: str) -> bool:
        key = anagram_key(word)
        group = self.groups.get(key)
        if not group or word not in group:
            return False
        group.remove(word)
        if not group:
            del self.groups[key]  # don't leave empty groups behind
        return True

    def anagrams_of(self, word: str) -> List[str]:
        return list(self.groups.get(anagram_key(word), []))

    @property
    def group_count(self) -> int:
        return len(self.groups)
