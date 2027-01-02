# Approach
# L1: hash each document's text (SHA-256) and compare with the last synced hashes to get
#     added / changed / deleted / unchanged. sync() chunks every added or changed doc.
# L2: plan all new chunks first, reuse any vector already stored for the same content hash,
#     embed each remaining unique text once in batches of max_batch, and only then commit,
#     so a failed embed call leaves the index exactly as it was.
# L3: a migration keeps a shadow index (chunk id -> hash + new-model vector). migrate_step
#     fills pending chunks in id order, sync dual-writes to both indexes, and cutover swaps
#     every vector at once after checking nothing is pending.
import hashlib


def sha256(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _is_pos_int(n) -> bool:
    return isinstance(n, int) and not isinstance(n, bool) and n >= 1


def chunk_text(text: str, size: int) -> List[str]:
    if not _is_pos_int(size):
        raise ValueError("chunk size must be a positive integer")
    return [text[i:i + size] for i in range(0, len(text), size)]


class Ingestor:
    def __init__(self, opts: dict):
        self._embedder = opts["embedder"]
        self._chunk_size = opts.get("chunkSize", 200)
        self._max_batch = opts.get("maxBatch", 64)
        if not _is_pos_int(self._chunk_size):
            raise ValueError("chunkSize must be a positive integer")
        if not _is_pos_int(self._max_batch):
            raise ValueError("maxBatch must be a positive integer")
        self._docs: Dict[str, dict] = {}    # doc id -> {"hash", "chunkIds"}
        self._store: Dict[str, dict] = {}   # chunk id -> StoredChunk
        self._migration: Optional[dict] = None  # {"embedder", "shadow": {chunk id -> {"hash", "vector"}}}

    @property
    def active_model(self) -> str:
        return self._embedder["model"]

    # ---------- L1 ----------

    def diff(self, docs: List[dict]) -> dict:
        seen = set()
        added, changed, unchanged = [], [], []
        for d in docs:
            if d["id"] in seen:
                raise Exception(f"duplicate document id: {d['id']}")
            seen.add(d["id"])
            old = self._docs.get(d["id"])
            if old is None:
                added.append(d["id"])
            elif old["hash"] != sha256(d["text"]):
                changed.append(d["id"])
            else:
                unchanged.append(d["id"])
        deleted = [i for i in self._docs if i not in seen]
        return {"added": sorted(added), "changed": sorted(changed),
                "deleted": sorted(deleted), "unchanged": sorted(unchanged)}

    def chunks(self) -> List[dict]:
        return [dict(self._store[i], vector=list(self._store[i]["vector"])) for i in sorted(self._store)]

    # ---------- L1 + L2 (+ dual writes in L3) ----------

    async def sync(self, docs: List[dict]) -> dict:
        d = self.diff(docs)
        by_id = {doc["id"]: doc for doc in docs}
        to_index = d["added"] + d["changed"]

        # 1. Plan the chunks of every new or changed document.
        planned = []
        for doc_id in to_index:
            for i, text in enumerate(chunk_text(by_id[doc_id]["text"], self._chunk_size)):
                planned.append({"id": f"{doc_id}#{i}", "docId": doc_id, "text": text, "hash": sha256(text)})

        # 2. Reuse vectors by content hash; embed the rest once per unique text.
        known = {c["hash"]: c["vector"] for c in self._store.values()}
        reused = sum(1 for p in planned if p["hash"] in known)
        fresh = await self._embed_missing(self._embedder, planned, known)

        shadow_known: Dict[str, List[float]] = {}
        shadow_fresh: Dict[str, List[float]] = {}
        m = self._migration
        if m is not None:  # dual write: new content never adds to the migration backlog
            shadow_known = {e["hash"]: e["vector"] for e in m["shadow"].values()}
            shadow_fresh = await self._embed_missing(m["embedder"], planned, shadow_known)

        # 3. Commit. Nothing above changed state, so a failure leaves the index untouched.
        removed = []
        for doc_id in d["deleted"] + d["changed"]:
            removed.extend(self._docs.pop(doc_id)["chunkIds"])
        planned_ids = {p["id"] for p in planned}
        stale = [cid for cid in removed if cid not in planned_ids]
        for cid in removed:
            self._store.pop(cid, None)
            if m is not None:
                m["shadow"].pop(cid, None)
        for p in planned:
            vector = known[p["hash"]] if p["hash"] in known else fresh[p["hash"]]
            self._store[p["id"]] = dict(p, vector=vector, model=self._embedder["model"])
            if m is not None:
                m["shadow"][p["id"]] = {"hash": p["hash"],
                                        "vector": shadow_known.get(p["hash"], shadow_fresh.get(p["hash"]))}
        for doc_id in to_index:
            self._docs[doc_id] = {"hash": sha256(by_id[doc_id]["text"]),
                                  "chunkIds": [p["id"] for p in planned if p["docId"] == doc_id]}

        return dict(d, embeddedChunks=len(fresh), reusedChunks=reused, deletedChunks=len(stale))

    # ---------- L3 ----------

    def start_migration(self, embedder: dict) -> None:
        if self._migration is not None:
            raise Exception("a migration is already running")
        if embedder["model"] == self._embedder["model"]:
            raise Exception("cannot migrate to the same model")
        self._migration = {"embedder": embedder, "shadow": {}}

    def migration_status(self) -> Optional[dict]:
        m = self._migration
        if m is None:
            return None
        total = len(self._store)
        return {"from": self._embedder["model"], "to": m["embedder"]["model"],
                "migrated": total - len(self._pending()), "total": total}

    async def migrate_step(self, max_chunks: int) -> dict:
        m = self._migration
        if m is None:
            raise Exception("no migration is running")
        if not _is_pos_int(max_chunks):
            raise ValueError("maxChunks must be a positive integer")
        batch = [self._store[i] for i in self._pending()[:max_chunks]]
        vectors = await self._embed_missing(m["embedder"], batch, {})
        for c in batch:
            m["shadow"][c["id"]] = {"hash": c["hash"], "vector": vectors[c["hash"]]}
        return {"migrated": len(batch), "remaining": len(self._pending())}

    def cutover(self) -> None:
        m = self._migration
        if m is None:
            raise Exception("no migration is running")
        left = len(self._pending())
        if left:
            raise Exception(f"migration incomplete: {left} chunks remaining")
        model = m["embedder"]["model"]
        for cid, c in self._store.items():
            self._store[cid] = dict(c, vector=m["shadow"][cid]["vector"], model=model)
        self._embedder = m["embedder"]
        self._migration = None

    def _pending(self) -> List[str]:
        """Active chunk ids (sorted) whose shadow vector is missing or out of date."""
        if self._migration is None:
            return []
        shadow = self._migration["shadow"]
        return [cid for cid in sorted(self._store)
                if cid not in shadow or shadow[cid]["hash"] != self._store[cid]["hash"]]

    async def _embed_missing(self, embedder: dict, items: List[dict], known: Dict[str, list]) -> Dict[str, list]:
        """Embed every unique text whose hash isn't in `known`, in batches. Returns hash -> vector."""
        todo: Dict[str, str] = {}
        for it in items:
            if it["hash"] not in known and it["hash"] not in todo:
                todo[it["hash"]] = it["text"]
        entries = list(todo.items())
        out: Dict[str, list] = {}
        for i in range(0, len(entries), self._max_batch):
            batch = entries[i:i + self._max_batch]
            vectors = await embedder["embed"]([text for _, text in batch])
            if len(vectors) != len(batch):
                raise Exception(
                    f"embedder returned {len(vectors)} vectors for {len(batch)} texts (length mismatch)")
            for (h, _), v in zip(batch, vectors):
                out[h] = v
        return out
