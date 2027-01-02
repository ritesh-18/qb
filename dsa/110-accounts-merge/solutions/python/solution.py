# L1/L2: union-find over emails; each root keeps its email list (merged small-into-large)
#        plus the earliest account's name, O(E log E) including the final sorts.
# L3: the same structure kept live: add() unions as accounts arrive, account_of() finds the
#     root in near O(1) and sorts its emails, snapshot() lists every root.


class AccountIndex:
    def __init__(self):
        self._id = {}          # email -> integer id
        self._parent = []
        self._members = []     # valid at roots only
        self._name = []        # valid at roots only
        self._order = []       # valid at roots only: arrival index of the group's first account
        self._groups = 0
        self._added = 0

    def _find(self, x):
        parent = self._parent
        root = x
        while parent[root] != root:
            root = parent[root]
        while parent[x] != root:
            parent[x], x = root, parent[x]
        return root

    def _union(self, a, b):
        ra, rb = self._find(a), self._find(b)
        if ra == rb:
            return
        if len(self._members[ra]) < len(self._members[rb]):
            ra, rb = rb, ra
        self._parent[rb] = ra
        self._members[ra].extend(self._members[rb])
        self._members[rb] = []
        if self._order[rb] < self._order[ra]:  # keep the earliest account's name
            self._order[ra] = self._order[rb]
            self._name[ra] = self._name[rb]
        self._groups -= 1

    def add(self, name: str, emails: List[str]) -> None:
        if not emails:
            raise ValueError("an account needs at least one email")
        order = self._added
        self._added += 1
        first = -1
        for e in emails:
            x = self._id.get(e)
            if x is None:
                x = len(self._parent)
                self._id[e] = x
                self._parent.append(x)
                self._members.append([e])
                self._name.append(name)
                self._order.append(order)
                self._groups += 1
            if first == -1:
                first = x
            else:
                self._union(first, x)

    def account_of(self, email: str) -> Optional[List[str]]:
        x = self._id.get(email)
        if x is None:
            return None
        r = self._find(x)
        return [self._name[r]] + sorted(self._members[r])

    @property
    def count(self) -> int:
        return self._groups

    def snapshot(self) -> List[List[str]]:
        out = [
            [self._name[x]] + sorted(self._members[x])
            for x in range(len(self._parent))
            if self._parent[x] == x
        ]
        out.sort(key=lambda acc: acc[1])  # emails are unique, so this order is total
        return out


def accounts_merge(accounts: List[List[str]]) -> List[List[str]]:
    index = AccountIndex()
    for acc in accounts:
        if len(acc) < 2:
            raise ValueError("each account must be [name, email, ...]")
        index.add(acc[0], acc[1:])
    return index.snapshot()
