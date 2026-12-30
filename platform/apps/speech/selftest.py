"""Round-trip check for a running speech server: Kokoro speaks a sentence, Whisper must hear it back.

    python apps/speech/selftest.py http://localhost:8100 [token]
"""
import json
import sys
import time
import urllib.request

base = (sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8100").rstrip("/")
token = sys.argv[2] if len(sys.argv) > 2 else ""
auth = {"Authorization": f"Bearer {token}"} if token else {}
failures = 0


def check(name, ok, detail=""):
    global failures
    failures += 0 if ok else 1
    print(f"{'✓' if ok else '✗'} {name}{'' if ok else f'  <- {detail}'}")


def call(path, data=None, headers=None):
    req = urllib.request.Request(base + path, data=data, headers={**auth, **(headers or {})}, method="POST" if data is not None else "GET")
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.status, dict(r.headers), r.read()


for _ in range(60):
    try:
        status, _, body = call("/health")
        if status == 200:
            break
    except Exception:
        time.sleep(2)
health = json.loads(body)
check("health", health.get("ok") is True and "kokoro" in health.get("tts", ""), health)

sentence = "The quick brown fox jumps over the lazy dog."
t0 = time.time()
status, headers, wav = call("/tts", json.dumps({"text": sentence, "voice": "af_heart"}).encode(), {"Content-Type": "application/json"})
tts_ms = (time.time() - t0) * 1000
check("tts returns a WAV", status == 200 and wav[:4] == b"RIFF" and len(wav) > 24000, f"{status} {len(wav)} bytes")
check(f"tts is quick ({tts_ms:.0f} ms)", tts_ms < 8000)

t0 = time.time()
status, _, body = call("/stt", wav, {"Content-Type": "audio/wav"})
heard = json.loads(body)["text"].lower()
check(f"whisper hears Kokoro ({(time.time() - t0) * 1000:.0f} ms): {heard!r}", all(w in heard for w in ["quick", "brown", "fox", "lazy", "dog"]), heard)

try:
    urllib.request.urlopen(urllib.request.Request(base + "/voices"), timeout=10)
    check("token required", not token, "request without token was accepted")
except urllib.error.HTTPError as e:
    check("token required", e.code == 401 or not token, e.code)

print("\nAll speech checks passed" if not failures else f"\n{failures} speech check(s) failed")
sys.exit(1 if failures else 0)
