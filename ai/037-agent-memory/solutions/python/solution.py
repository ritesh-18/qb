# Approach
# L1: store {id, text, vector, timestamps} in an insertion-ordered dict; recall embeds the
#     query, scores every fact by cosine and sorts by score (a stable sort keeps insertion
#     order on ties).
# L2: remember() first finds the most similar live fact; at or above the threshold it
#     overwrites that fact's text/vector. Optional half-life decay multiplies the score by
#     0.5 ** (age / half_life).
# L3: facts may carry expiresAt; expired facts are filtered out everywhere and removed by
#     sweep(). Text is redacted (emails, long phone numbers) before it reaches the embedder.
import time

EMAIL_RE = re.compile(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}')
PHONE_RE = re.compile(r'\+?\d(?:[\s-]?\d){9,}')  # 10+ digits, optional +, single separators


def cosine(a: List[float], b: List[float]) -> float:
    if len(a) != len(b):
        raise ValueError('vector dimensions differ')
    dot = sum(x * y for x, y in zip(a, b))
    na = sum(x * x for x in a)
    nb = sum(y * y for y in b)
    if na == 0 or nb == 0:
        return 0  # a zero vector is similar to nothing
    return dot / math.sqrt(na * nb)


def redact_pii(text: str) -> str:
    return PHONE_RE.sub('[PHONE]', EMAIL_RE.sub('[EMAIL]', text))


class AgentMemory:
    def __init__(self, opts: dict):
        self._embed = opts['embed']
        self._now = opts.get('now') or (lambda: int(time.time() * 1000))
        self._threshold = 0.9 if opts.get('dedupeThreshold') is None else opts['dedupeThreshold']
        self._half_life = opts.get('halfLifeMs')
        self._redact = opts.get('redact') or redact_pii
        self._entries: Dict[str, dict] = {}
        self._next_id = 1

    def _expired(self, e: dict, now: float) -> bool:
        return e.get('expiresAt') is not None and now >= e['expiresAt']

    def _live(self, now: float) -> List[dict]:
        return [e for e in self._entries.values() if not self._expired(e, now)]

    async def remember(self, text: str, opts: dict = None) -> dict:
        if not text.strip():
            raise TypeError('fact text must not be empty')
        clean = self._redact(text)  # redact BEFORE the text leaves the process
        vector = await self._embed(clean)
        now = self._now()
        ttl = (opts or {}).get('ttlMs')
        expires_at = now + ttl if ttl is not None else None

        best, best_sim = None, -math.inf
        for e in self._live(now):
            s = cosine(vector, e['vector'])
            if s > best_sim:
                best, best_sim = e, s
        if best is not None and best_sim >= self._threshold:
            best.update(text=clean, vector=vector, updatedAt=now, expiresAt=expires_at)
            return {'id': best['id'], 'merged': True}

        fid = f'm{self._next_id}'
        self._next_id += 1
        self._entries[fid] = {'id': fid, 'text': clean, 'vector': vector,
                              'createdAt': now, 'updatedAt': now, 'expiresAt': expires_at}
        return {'id': fid, 'merged': False}

    async def recall(self, query: str, k: int) -> List[dict]:
        if k <= 0 or not self._entries:
            return []
        qv = await self._embed(self._redact(query))
        now = self._now()
        scored = []
        for e in self._live(now):
            score = cosine(qv, e['vector'])
            if self._half_life is not None:
                score *= 0.5 ** ((now - e['updatedAt']) / self._half_life)
            scored.append((score, e))
        scored.sort(key=lambda p: -p[0])  # stable: ties keep insertion order
        return [{'id': e['id'], 'text': e['text'], 'score': s} for s, e in scored[:k]]

    def get(self, id: str) -> Optional[dict]:
        e = self._entries.get(id)
        if e is None or self._expired(e, self._now()):
            return None
        fact = {k: e[k] for k in ('id', 'text', 'createdAt', 'updatedAt')}
        if e['expiresAt'] is not None:
            fact['expiresAt'] = e['expiresAt']
        return fact

    def size(self) -> int:
        return len(self._live(self._now()))

    def forget(self, id: str) -> bool:
        return self._entries.pop(id, None) is not None

    def sweep(self) -> int:
        now = self._now()
        expired = [fid for fid, e in self._entries.items() if self._expired(e, now)]
        for fid in expired:
            del self._entries[fid]
        return len(expired)
