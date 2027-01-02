# User feedback (thumbs up/down) on LLM responses, turned into eval cases.
# L1: responses by id; votes as response -> {user -> latest vote}, so a changed mind replaces the
#     old vote (and takes the time of the change, from the injected clock).
# L2: group responses by prompt version and tally votes cast at or after `since`; approval rate is
#     up / (up + down), None when nobody voted; sorted by version.
# L3: net-negative responses grouped by normalized input (case, whitespace, trailing ?.!); the case
#     id is a sha256 of that key, so it is stable across runs. create_eval_cases remembers emitted
#     ids and returns only new cases.
import hashlib


def normalize_input(s: str) -> str:
    """Same question asked slightly differently should become one eval case."""
    s = re.sub(r'\s+', ' ', s.lower()).strip()
    return re.sub(r'[?.!]+$', '', s).strip()


class FeedbackStore:
    def __init__(self, opts: dict):
        self._now = opts['now']
        self._responses = {}  # id -> response record (insertion order = registration order)
        self._votes = {}  # response id -> {user id -> vote}
        self._emitted = set()

    # ---------- L1 ----------

    def register_response(self, r: dict) -> None:
        if r['id'] in self._responses:
            raise RuntimeError(f"response {r['id']} already registered")
        self._responses[r['id']] = dict(r)
        self._votes[r['id']] = {}

    def record(self, f: dict) -> None:
        if f.get('rating') not in ('up', 'down'):
            raise TypeError(f"bad rating {f.get('rating')}")
        by_user = self._votes.get(f['responseId'])
        if by_user is None:
            raise LookupError(f"unknown response {f['responseId']}")
        # One vote per user per response: a changed mind replaces the old vote.
        by_user[f['userId']] = {'rating': f['rating'], 'comment': f.get('comment'), 'at': self._now()}

    def counts(self, response_id: str) -> dict:
        by_user = self._votes.get(response_id)
        if by_user is None:
            raise LookupError(f'unknown response {response_id}')
        return self._tally(by_user.values())

    @staticmethod
    def _tally(votes: Iterable[dict], since: float = -math.inf) -> dict:
        ratings = Counter(v['rating'] for v in votes if v['at'] >= since)
        return {'up': ratings['up'], 'down': ratings['down']}

    # ---------- L2 ----------

    def by_prompt_version(self, opts: dict = None) -> List[dict]:
        since = (opts or {}).get('since')
        since = -math.inf if since is None else since
        stats = {}
        for r in self._responses.values():
            s = stats.setdefault(r['promptVersion'], {'promptVersion': r['promptVersion'], 'responses': 0, 'up': 0, 'down': 0})
            t = self._tally(self._votes[r['id']].values(), since)
            s['responses'] += 1
            s['up'] += t['up']
            s['down'] += t['down']
        out = []
        for version in sorted(stats):
            s = stats[version]
            voted = s['up'] + s['down']
            out.append({**s, 'approvalRate': s['up'] / voted if voted else None})
        return out

    # ---------- L3 ----------

    def eval_cases(self) -> List[dict]:
        """All current eval cases: responses with more down than up votes, grouped by normalized input."""
        groups = {}
        for r in self._responses.values():
            by_user = self._votes[r['id']]
            t = self._tally(by_user.values())
            if t['down'] == 0 or t['down'] <= t['up']:
                continue
            key = normalize_input(r['input'])
            c = groups.get(key)
            if c is None:
                c = groups[key] = {
                    'id': 'case-' + hashlib.sha256(key.encode('utf-8')).hexdigest()[:12],
                    'input': r['input'],
                    'badOutputs': [],
                    'comments': [],
                    'promptVersions': [],
                    'responseIds': [],
                    'downvotes': 0,
                }
            c['downvotes'] += t['down']
            c['responseIds'].append(r['id'])
            if r['output'] not in c['badOutputs']:
                c['badOutputs'].append(r['output'])
            if r['promptVersion'] not in c['promptVersions']:
                c['promptVersions'].append(r['promptVersion'])
            for v in by_user.values():
                comment = (v['comment'] or '').strip()
                if v['rating'] == 'down' and comment and comment not in c['comments']:
                    c['comments'].append(comment)
        for c in groups.values():
            c['promptVersions'].sort()
        return sorted(groups.values(), key=lambda c: (-c['downvotes'], c['id']))

    def create_eval_cases(self) -> List[dict]:
        """Only the cases not returned by an earlier call. Safe to run on a schedule."""
        fresh = [c for c in self.eval_cases() if c['id'] not in self._emitted]
        self._emitted.update(c['id'] for c in fresh)
        return fresh
