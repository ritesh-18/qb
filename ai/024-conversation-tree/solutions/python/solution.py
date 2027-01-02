# Approach
# L1: nodes in a dict by id plus a parent -> [child ids] index (creation order); roots live
#     under a sentinel key. pathTo walks parent ids up and reverses.
# L2: each parent key remembers its active child. edit() adds a sibling (never overwrites);
#     switch_to() marks every node on the path as active at its level.
# L3: export strips ids; prune removes a subtree iteratively and falls back to the newest
#     remaining sibling; stats is one DFS over the tree.
import time

_ROOT = "\0root"  # key for "no parent"; cannot clash with a real id


class ConversationTree:
    def __init__(self, opts: dict = None):
        opts = opts or {}
        counter = itertools.count(1)
        self._id_gen = opts.get("idGen") or (lambda: f"n{next(counter)}")
        self._now = opts.get("now") or (lambda: int(time.time() * 1000))
        self._nodes: Dict[str, dict] = {}
        self._kids: Dict[str, List[str]] = defaultdict(list)
        self._active: Dict[str, str] = {}

    @staticmethod
    def _key(parent_id: Optional[str]) -> str:
        return _ROOT if parent_id is None else parent_id

    def _must(self, id: str) -> dict:
        if id not in self._nodes:
            raise Exception(f"unknown message id: {id}")
        return self._nodes[id]

    # ---------- L1 ----------

    def add(self, parent_id: Optional[str], role: str, content: str) -> dict:
        if parent_id is not None:
            self._must(parent_id)
        id = self._id_gen()
        if id in self._nodes:
            raise Exception(f"duplicate id: {id}")
        node = {"id": id, "parentId": parent_id, "role": role, "content": content, "createdAt": self._now()}
        self._nodes[id] = node
        k = self._key(parent_id)
        self._kids[k].append(id)
        self._active[k] = id  # a new reply becomes the visible one
        return dict(node)  # hand out a copy so callers cannot mutate the tree

    def get(self, id: str) -> Optional[dict]:
        node = self._nodes.get(id)
        return None if node is None else dict(node)

    def children(self, id: Optional[str]) -> List[dict]:
        if id is not None:
            self._must(id)
        return [dict(self._nodes[c]) for c in self._kids.get(self._key(id), [])]

    def path_to(self, id: str) -> List[dict]:
        path = []
        cur = self._must(id)
        while cur is not None:
            path.append(dict(cur))
            cur = None if cur["parentId"] is None else self._nodes.get(cur["parentId"])
        return path[::-1]

    # ---------- L2 ----------

    def edit(self, id: str, content: str) -> dict:
        old = self._must(id)
        return self.add(old["parentId"], old["role"], content)

    def switch_to(self, id: str) -> None:
        for node in self.path_to(id):
            self._active[self._key(node["parentId"])] = node["id"]

    def active_path(self) -> List[dict]:
        path = []
        nxt = self._active.get(_ROOT)
        while nxt is not None:
            path.append(dict(self._nodes[nxt]))
            nxt = self._active.get(nxt)
        return path

    def sibling_info(self, id: str) -> dict:
        node = self._must(id)
        siblings = self._kids[self._key(node["parentId"])]
        return {"index": siblings.index(id) + 1, "total": len(siblings)}

    # ---------- L3 ----------

    def export_thread(self, leaf_id: str = None) -> List[dict]:
        path = self.active_path() if leaf_id is None else self.path_to(leaf_id)
        return [{"role": n["role"], "content": n["content"]} for n in path]

    def prune(self, id: str) -> int:
        node = self._must(id)
        removed = 0
        stack = [id]
        while stack:
            cur = stack.pop()
            stack.extend(self._kids.pop(cur, []))
            self._active.pop(cur, None)
            del self._nodes[cur]
            removed += 1
        k = self._key(node["parentId"])
        siblings = [c for c in self._kids.get(k, []) if c != id]
        if siblings:
            self._kids[k] = siblings
        else:
            self._kids.pop(k, None)
        if self._active.get(k) == id:
            if siblings:
                self._active[k] = siblings[-1]  # most recently created remaining sibling
            else:
                del self._active[k]
        return removed

    def stats(self) -> dict:
        leaves = branch_points = max_depth = 0
        stack = [(c, 1) for c in self._kids.get(_ROOT, [])]
        while stack:
            id, depth = stack.pop()
            max_depth = max(max_depth, depth)
            kids = self._kids.get(id, [])
            if not kids:
                leaves += 1
            if len(kids) > 1:
                branch_points += 1
            stack.extend((c, depth + 1) for c in kids)
        return {"nodes": len(self._nodes), "leaves": leaves, "branchPoints": branch_points, "maxDepth": max_depth}
