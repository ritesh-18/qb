# L1: submit() registers a job and returns its id at once; the job's run coroutine is
#     awaited by wait(), which records the result or error; get() polls a view of the job.
# L2: on finish, POST a JSON body signed with HMAC-SHA256 over "timestamp.body"; retry 5xx,
#     429 and network errors with exponential backoff (1 s, 2 s, ...), never other 4xx.
#     verifySignature checks the timestamp window, then compares in constant time.
# L3: cancel() flips the signal and finishes the job as cancelled (a late result is
#     ignored); finished jobs expire after resultTtlMs: hidden by get(), removed by sweep().

import asyncio
import hashlib
import hmac
import json

TS_HEADER = "x-webhook-timestamp"
SIG_HEADER = "x-webhook-signature"


def _num(x):
    """Format a number the way JavaScript does: 1000.0 -> "1000"."""
    return str(int(x)) if float(x).is_integer() else repr(float(x))


def sign(secret: str, timestamp: int, body: str) -> str:
    # Signing the timestamp with the body stops an attacker replaying an old body with a fresh timestamp.
    msg = f"{_num(timestamp)}.{body}".encode()
    return "sha256=" + hmac.new(secret.encode(), msg, hashlib.sha256).hexdigest()


def verify_signature(secret: str, body: str, headers: Dict[str, str], now: int, tolerance_ms: int = None) -> bool:
    tolerance = 300_000 if tolerance_ms is None else tolerance_ms
    sig = headers.get(SIG_HEADER)
    try:
        ts = float(headers.get(TS_HEADER))
    except (TypeError, ValueError):
        return False
    if not sig or not math.isfinite(ts):
        return False
    if abs(now - ts) > tolerance:
        return False  # too old: possible replay
    return hmac.compare_digest(sign(secret, ts, body).encode(), sig.encode())


class _Signal:
    def __init__(self):
        self.aborted = False


class JobApi:
    def __init__(self, opts: dict):
        self._opts = opts
        self._now = opts["now"]
        self._jobs = {}
        self._seq = 0

    def submit(self, input: str, opts: dict = None) -> str:
        if not isinstance(input, str) or not input.strip():
            raise Exception("input must be a non-empty string")
        webhook_url = (opts or {}).get("webhookUrl")
        if webhook_url is not None and not (self._opts.get("deliver") and self._opts.get("secret")):
            raise Exception("webhooks need deliver and secret to be configured")
        new_id = self._opts.get("newId")
        if new_id:
            job_id = new_id()
        else:
            self._seq += 1
            job_id = f"job_{self._seq}"
        self._jobs[job_id] = {
            "id": job_id, "status": "running", "createdAt": self._now(), "input": input,
            "webhookUrl": webhook_url, "signal": _Signal(), "deliveries": [],
            "started": False, "webhookPending": False,
        }
        return job_id

    def get(self, id: str) -> Optional[dict]:
        job = self._jobs.get(id)
        return self._view(job) if job else None

    async def wait(self, id: str) -> dict:
        job = self._jobs.get(id)
        if job is None:
            raise Exception(f"unknown job: {id}")
        if job["status"] == "running" and not job["started"]:
            job["started"] = True
            try:
                result = await self._opts["run"](job["input"], job["signal"])
                self._finish(job, "succeeded", result=result)
            except Exception as e:  # noqa: BLE001 - the job failed
                self._finish(job, "failed", error=str(e))
        if job["webhookPending"]:
            job["webhookPending"] = False
            await self._deliver_webhook(job)
        return self._view(job)

    def deliveries(self, id: str) -> List[dict]:
        job = self._jobs.get(id)
        return list(job["deliveries"]) if job else []

    def cancel(self, id: str) -> bool:
        job = self._jobs.get(id)
        if job is None or job["status"] != "running":
            return False
        job["signal"].aborted = True
        self._finish(job, "cancelled")
        return True

    def sweep(self) -> int:
        expired = [job_id for job_id, job in self._jobs.items() if self._is_expired(job)]
        for job_id in expired:
            del self._jobs[job_id]
        return len(expired)

    def _is_expired(self, job):
        ttl = self._opts.get("resultTtlMs")
        ttl = math.inf if ttl is None else ttl
        return job.get("finishedAt") is not None and self._now() - job["finishedAt"] >= ttl

    def _view(self, job):
        if self._is_expired(job):
            return {"id": job["id"], "status": "expired", "createdAt": job["createdAt"], "finishedAt": job["finishedAt"]}
        view = {"id": job["id"], "status": job["status"], "createdAt": job["createdAt"]}
        for key in ("result", "error", "finishedAt"):
            if job.get(key) is not None:
                view[key] = job[key]
        return view

    def _finish(self, job, status, result=None, error=None):
        if job["status"] != "running":
            return  # e.g. run() resolved after a cancel: ignore it
        job.update(status=status, result=result, error=error, finishedAt=self._now())
        job["webhookPending"] = bool(job["webhookUrl"])

    async def _deliver_webhook(self, job):
        deliver, secret = self._opts["deliver"], self._opts["secret"]
        sleep = self._opts.get("sleep") or (lambda ms: asyncio.sleep(ms / 1000))
        max_attempts = self._opts.get("maxDeliveryAttempts") or 3
        payload = {"id": job["id"], "status": job["status"]}
        for key in ("result", "error"):
            if job.get(key) is not None:
                payload[key] = job[key]
        body = json.dumps(payload, separators=(",", ":"), ensure_ascii=False)
        for attempt in range(1, max_attempts + 1):
            ts = self._now()
            headers = {"content-type": "application/json", TS_HEADER: _num(ts), SIG_HEADER: sign(secret, ts, body)}
            try:
                res = await deliver(job["webhookUrl"], body, headers)
                job["deliveries"].append({"attempt": attempt, "status": res["status"]})
                if 200 <= res["status"] < 300:
                    return
                # other 4xx: the receiver rejected it, retrying won't help
                retry = res["status"] >= 500 or res["status"] == 429
            except Exception as e:  # noqa: BLE001 - network error: retry
                job["deliveries"].append({"attempt": attempt, "error": str(e)})
                retry = True
            if not retry or attempt == max_attempts:
                return
            await sleep(1000 * 2 ** (attempt - 1))
