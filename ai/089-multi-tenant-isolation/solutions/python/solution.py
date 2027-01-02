# L1: documents live under "tenant/id" keys (a tenant id can't contain "/", so keys never
#     collide); forTenant() returns a handle with the tenant id fixed, and the index filters
#     by tenant BEFORE ranking by cosine, so small tenants still get k results.
# L2: per-tenant quotas (setQuota overrides the default): maxDocs counts only new ids,
#     maxQueriesPerMinute uses a sliding one-minute window of query timestamps.
# L3: defence in depth: every index hit is re-checked against the tenant's own documents
#     (a leak is audited and raises IsolationError); every operation is audited, and
#     purgeTenant removes one tenant's documents from both the store and the index.
#
# QuotaError(tenantId, kind) is provided by the question.

import json
import time

TENANT_RE = re.compile(r"[a-z0-9-]{1,64}")
MINUTE = 60_000


class IsolationError(Exception):
    pass


def _cosine(a, b):
    dot = na = nb = 0
    for i, x in enumerate(a):
        y = b[i] if i < len(b) else 0
        dot += x * y
        na += x * x
        nb += y * y
    return 0 if na == 0 or nb == 0 else dot / math.sqrt(na * nb)


class InMemoryIndex:
    def __init__(self):
        self._items = {}  # key -> (tenant_id, vector)

    def upsert(self, key: str, tenant_id: str, vector: List[float]) -> None:
        self._items[key] = (tenant_id, list(vector))

    def remove(self, key: str) -> None:
        self._items.pop(key, None)

    def query(self, vector: List[float], k: int, filter: dict) -> List[dict]:
        # Filter BEFORE ranking: post-filtering a global top-k can return fewer than k results for small tenants.
        hits = [
            {"key": key, "tenantId": tenant, "score": _cosine(vector, vec)}
            for key, (tenant, vec) in self._items.items()
            if tenant == filter["tenantId"]
        ]
        hits.sort(key=lambda h: (-h["score"], h["key"]))
        return hits[: int(k)]


class TenantHandle:
    """A store view with the tenant id fixed: callers can't pass another tenant's id per call."""

    def __init__(self, store, tenant_id):
        self._store = store
        self.tenant_id = tenant_id

    def upsert(self, id: str, text: str) -> None:
        self._store._upsert(self.tenant_id, id, text)

    def get(self, id: str) -> Optional[dict]:
        text = self._store._docs.get(self.tenant_id, {}).get(id)
        return None if text is None else {"id": id, "text": text}

    def delete(self, id: str) -> bool:
        return self._store._remove(self.tenant_id, id)

    def search(self, query: str, k: int) -> List[dict]:
        return self._store._search(self.tenant_id, query, k)

    def count(self) -> int:
        return len(self._store._docs.get(self.tenant_id, {}))


class TenantStore:
    def __init__(self, opts: dict):
        self._embed = opts["embed"]
        self._now = opts.get("now") or (lambda: int(time.time() * 1000))
        self._index = opts.get("index") or InMemoryIndex()
        self._default_quota = {"maxDocs": math.inf, "maxQueriesPerMinute": math.inf, **(opts.get("defaultQuota") or {})}
        self._quotas = {}  # tenant -> partial quota
        self._docs = {}  # tenant -> {id: text}
        self._query_log = {}  # tenant -> query timestamps
        self._audit = []

    def for_tenant(self, tenant_id: str) -> TenantHandle:
        self._check_tenant(tenant_id)
        return TenantHandle(self, tenant_id)

    def set_quota(self, tenant_id: str, quota: dict) -> None:
        self._check_tenant(tenant_id)
        self._quotas[tenant_id] = {**self._quotas.get(tenant_id, {}), **quota}

    def audit_log(self, tenant_id: str = None) -> List[dict]:
        return [dict(e) for e in self._audit if tenant_id is None or e["tenantId"] == tenant_id]

    def purge_tenant(self, tenant_id: str) -> int:
        self._check_tenant(tenant_id)
        mine = self._docs.pop(tenant_id, {})
        for doc_id in mine:
            self._index.remove(self._key(tenant_id, doc_id))
        self._query_log.pop(tenant_id, None)
        self._log(tenant_id, "purge", str(len(mine)))
        return len(mine)

    # ---------- internals ----------

    @staticmethod
    def _check_tenant(tenant_id):
        if not isinstance(tenant_id, str) or not TENANT_RE.fullmatch(tenant_id):
            raise Exception(f"invalid tenant id: {json.dumps(tenant_id)}")

    @staticmethod
    def _key(tenant_id, doc_id):
        return f"{tenant_id}/{doc_id}"

    def _quota(self, tenant_id):
        return {**self._default_quota, **self._quotas.get(tenant_id, {})}

    def _log(self, tenant_id, action, detail=None):
        event = {"at": self._now(), "tenantId": tenant_id, "action": action}
        if detail is not None:
            event["detail"] = detail
        self._audit.append(event)

    def _upsert(self, tenant_id, doc_id, text):
        mine = self._docs.get(tenant_id, {})
        if doc_id not in mine and len(mine) >= self._quota(tenant_id)["maxDocs"]:
            self._log(tenant_id, "quota_denied", "docs")
            raise QuotaError(tenant_id, "docs")
        self._index.upsert(self._key(tenant_id, doc_id), tenant_id, self._embed(text))
        mine[doc_id] = text
        self._docs[tenant_id] = mine
        self._log(tenant_id, "upsert", doc_id)

    def _remove(self, tenant_id, doc_id):
        mine = self._docs.get(tenant_id)
        if not mine or doc_id not in mine:
            return False
        del mine[doc_id]
        self._index.remove(self._key(tenant_id, doc_id))
        self._log(tenant_id, "delete", doc_id)
        return True

    def _search(self, tenant_id, query, k):
        if k != int(k) or k < 1:
            raise ValueError("k must be a positive integer")
        # Sliding one-minute window of query timestamps.
        t = self._now()
        recent = [ts for ts in self._query_log.get(tenant_id, []) if ts > t - MINUTE]
        self._query_log[tenant_id] = recent
        if len(recent) >= self._quota(tenant_id)["maxQueriesPerMinute"]:
            self._log(tenant_id, "quota_denied", "queries")
            raise QuotaError(tenant_id, "queries")
        recent.append(t)

        hits = self._index.query(self._embed(query), int(k), {"tenantId": tenant_id})
        mine = self._docs.get(tenant_id, {})
        prefix = f"{tenant_id}/"
        out = []
        for h in hits:
            # Defence in depth: never trust the index filter alone.
            doc_id = h["key"][len(prefix):] if h["key"].startswith(prefix) else None
            text = mine.get(doc_id) if doc_id is not None else None
            if h["tenantId"] != tenant_id or text is None:
                self._log(tenant_id, "leak_blocked", h["key"])
                raise IsolationError(f"index returned a result outside tenant {tenant_id}")
            out.append({"id": doc_id, "text": text, "score": h["score"]})
        self._log(tenant_id, "search", ",".join(h["id"] for h in out))
        return out
