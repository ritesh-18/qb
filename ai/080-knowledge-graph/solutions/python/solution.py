# In-memory knowledge graph of (subject, predicate, object) triples.
# L1: three nested-dict indexes (spo, pos, osp) so every query shape is a direct lookup; results
#     are sorted by (s, p, o). add/remove keep all three indexes and the count in step.
# L2: neighbors = outgoing objects + incoming subjects; two_hop follows p1 then p2; find_paths is
#     a DFS over outgoing edges with a visited set (simple paths only), sorted shortest first.
# L3: entity resolution with a union-find style parent map (with path compression) plus a
#     normalized-alias table; merge rewrites every triple touching the dropped entity onto the
#     kept one, deduping and dropping self-loops.


def _norm(name: str) -> str:
    return re.sub(r'\s+', ' ', name.strip()).lower()


def _index_add(idx: dict, a: str, b: str, c: str) -> None:
    idx.setdefault(a, {}).setdefault(b, set()).add(c)


def _index_remove(idx: dict, a: str, b: str, c: str) -> None:
    inner = idx.get(a)
    if not inner or b not in inner:
        return
    inner[b].discard(c)
    if not inner[b]:
        del inner[b]
    if not inner:
        del idx[a]


def _triple_key(t: dict) -> tuple:
    return t['s'], t['p'], t['o']


class KnowledgeGraph:
    def __init__(self):
        self._spo = {}
        self._pos = {}
        self._osp = {}
        self._count = 0
        # L3: entity resolution
        self._alias_key = {}  # normalized alias -> entity
        self._alias_text = {}  # normalized alias -> original text
        self._parent = {}  # merged entity -> the entity it was merged into

    # ---------- L1 ----------

    def add(self, s: str, p: str, o: str) -> bool:
        if not s.strip() or not p.strip() or not o.strip():
            raise TypeError('subject, predicate and object must be non-empty')
        return self._add_raw(self.resolve(s), p, self.resolve(o))

    def has(self, s: str, p: str, o: str) -> bool:
        return self.resolve(o) in self._spo.get(self.resolve(s), {}).get(p, ())

    def remove(self, s: str, p: str, o: str) -> bool:
        return self._remove_raw(self.resolve(s), p, self.resolve(o))

    @property
    def size(self) -> int:
        return self._count

    def query(self, pattern: dict = None) -> List[dict]:
        pattern = pattern or {}
        s = None if pattern.get('s') is None else self.resolve(pattern['s'])
        o = None if pattern.get('o') is None else self.resolve(pattern['o'])
        p = pattern.get('p')
        if s is not None:
            found = [(s, pp, oo) for pp, objs in self._spo.get(s, {}).items() if p is None or pp == p
                     for oo in objs if o is None or oo == o]
        elif o is not None:
            found = [(ss, pp, o) for ss, preds in self._osp.get(o, {}).items()
                     for pp in preds if p is None or pp == p]
        elif p is not None:
            found = [(ss, p, oo) for oo, subs in self._pos.get(p, {}).items() for ss in subs]
        else:
            found = [(ss, pp, oo) for ss, preds in self._spo.items() for pp, objs in preds.items() for oo in objs]
        return [{'s': a, 'p': b, 'o': c} for a, b, c in sorted(found)]

    def _add_raw(self, s: str, p: str, o: str) -> bool:
        if o in self._spo.get(s, {}).get(p, ()):
            return False
        _index_add(self._spo, s, p, o)
        _index_add(self._pos, p, o, s)
        _index_add(self._osp, o, s, p)
        self._count += 1
        return True

    def _remove_raw(self, s: str, p: str, o: str) -> bool:
        if o not in self._spo.get(s, {}).get(p, ()):
            return False
        _index_remove(self._spo, s, p, o)
        _index_remove(self._pos, p, o, s)
        _index_remove(self._osp, o, s, p)
        self._count -= 1
        return True

    # ---------- L2 ----------

    def neighbors(self, entity: str) -> List[str]:
        e = self.resolve(entity)
        out = {o for objs in self._spo.get(e, {}).values() for o in objs}
        out.update(self._osp.get(e, {}))
        out.discard(e)
        return sorted(out)

    def two_hop(self, start: str, p1: str, p2: str) -> List[str]:
        """Objects reachable as start -p1-> x -p2-> result."""
        out = set()
        for mid in self._spo.get(self.resolve(start), {}).get(p1, ()):
            out.update(self._spo.get(mid, {}).get(p2, ()))
        return sorted(out)

    def find_paths(self, from_: str, to: str, max_hops: int = 2) -> List[List[dict]]:
        """All simple paths along outgoing edges, shortest first."""
        if max_hops != int(max_hops) or not 1 <= max_hops <= 3:
            raise ValueError('maxHops must be 1, 2 or 3')
        start, goal = self.resolve(from_), self.resolve(to)
        paths = []

        def visit(node: str, path: List[dict], seen: Set[str]) -> None:
            if len(path) == max_hops:
                return
            for p, objs in self._spo.get(node, {}).items():
                for o in objs:
                    if o in seen:
                        continue  # no cycles
                    step = path + [{'s': node, 'p': p, 'o': o}]
                    if o == goal:
                        paths.append(step)
                    else:
                        seen.add(o)
                        visit(o, step, seen)
                        seen.discard(o)

        if start != goal:
            visit(start, [], {start})
        paths.sort(key=lambda path: (len(path), [_triple_key(t) for t in path]))
        return paths

    # ---------- L3 ----------

    def _find(self, e: str) -> str:
        root = e
        while root in self._parent:
            root = self._parent[root]
        # Path compression keeps alias chains short.
        while e != root:
            self._parent[e], e = root, self._parent[e]
        return root

    def resolve(self, name: str) -> str:
        return self._find(self._alias_key.get(_norm(name), name))

    def _register_alias(self, alias: str, entity: str) -> None:
        key = _norm(alias)
        self._alias_key[key] = entity
        self._alias_text.setdefault(key, alias.strip())

    def add_alias(self, alias: str, canonical: str) -> None:
        target = self.resolve(canonical)
        existing = self._alias_key.get(_norm(alias))
        if existing is not None and self._find(existing) != target:
            raise RuntimeError(f'alias conflict: "{alias}" already refers to {self._find(existing)}')
        self._register_alias(canonical, target)
        # If the alias is already an entity with triples, its facts move too.
        alias_entity = self._find(alias.strip())
        if alias_entity != target and (alias_entity in self._spo or alias_entity in self._osp):
            self.merge(target, alias_entity)
        self._register_alias(alias, target)

    def merge(self, keep: str, drop: str) -> int:
        """Merge `drop` into `keep`. Returns how many triples were rewritten."""
        k, d = self.resolve(keep), self.resolve(drop)
        if k == d:
            return 0
        touched = {_triple_key(t) for t in self.query({'s': d}) + self.query({'o': d})}
        for s, p, o in touched:
            self._remove_raw(s, p, o)
        for s, p, o in touched:
            s, o = (k if s == d else s), (k if o == d else o)
            if s != o:  # "Bangalore sameAs Bengaluru" would become a self-loop
                self._add_raw(s, p, o)
        self._parent[d] = k
        self._register_alias(k, k)
        self._register_alias(d, k)
        return len(touched)

    def aliases_of(self, entity: str) -> List[str]:
        e = self.resolve(entity)
        return sorted(
            text for key, text in self._alias_text.items()
            if self._find(self._alias_key[key]) == e and text != e
        )
