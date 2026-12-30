"""qbank speech service: Kokoro-82M (full precision, ONNX) speaks, faster-whisper listens. CPU only.

Endpoints (all but /health need `Authorization: Bearer $SPEECH_TOKEN` when SPEECH_TOKEN is set):
  GET  /health   -> {"ok": true, "tts": ..., "stt": ..., "threads": n}
  GET  /voices   -> {"voices": [...]}
  POST /tts      {"text", "voice", "speed"} -> audio/wav (24 kHz, 16-bit mono)
  POST /stt      body = audio (wav, webm, ogg, mp3...) -> {"text", "seconds", "ms"}
"""
from __future__ import annotations

import asyncio
import io
import logging
import os
import re
import threading
import time
import wave

import numpy as np
import onnxruntime as ort
from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import Response
from faster_whisper import WhisperModel
from kokoro_onnx import Kokoro
from pydantic import BaseModel, Field

log = logging.getLogger("speech")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

MODELS = os.environ.get("MODELS_DIR", "/models")
KOKORO_MODEL = os.environ.get("KOKORO_MODEL", f"{MODELS}/kokoro-v1.0.onnx")  # fp32, full precision
KOKORO_VOICES = os.environ.get("KOKORO_VOICES", f"{MODELS}/voices-v1.0.bin")
WHISPER_MODEL = os.environ.get("WHISPER_MODEL", "small.en")
WHISPER_COMPUTE = os.environ.get("WHISPER_COMPUTE", "int8")
# Measured on 8-12 core CPUs: past ~4-6 threads these models get slower, not faster.
CORES = os.cpu_count() or 4
TTS_THREADS = int(os.environ.get("TTS_THREADS", str(min(4, CORES))))
STT_THREADS = int(os.environ.get("STT_THREADS", str(min(6, CORES))))
TOKEN = os.environ.get("SPEECH_TOKEN", "")
MAX_TEXT = 1200
MAX_AUDIO_BYTES = 12 * 1024 * 1024


def _kokoro() -> Kokoro:
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = TTS_THREADS
    opts.inter_op_num_threads = 1
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL
    session = ort.InferenceSession(KOKORO_MODEL, sess_options=opts, providers=["CPUExecutionProvider"])
    return Kokoro.from_session(session, KOKORO_VOICES)


t0 = time.time()
tts = _kokoro()
stt = WhisperModel(WHISPER_MODEL, device="cpu", compute_type=WHISPER_COMPUTE, cpu_threads=STT_THREADS, download_root=f"{MODELS}/whisper")
VOICES = sorted(tts.get_voices())
# One synthesis and one transcription at a time each: they already use every core.
tts_lock = threading.Lock()
stt_lock = threading.Lock()
# Warm up, so the first real request isn't slow.
tts.create("Hello.", voice="af_heart", speed=1.0, lang="en-us")
stt.transcribe(np.zeros(16000, dtype=np.float32), language="en", beam_size=1)
log.info("ready in %.1fs: kokoro fp32 (%d voices, %d threads), whisper %s/%s (%d threads)", time.time() - t0, len(VOICES), TTS_THREADS, WHISPER_MODEL, WHISPER_COMPUTE, STT_THREADS)

app = FastAPI(title="qbank speech", docs_url=None, redoc_url=None)


def auth(authorization: str | None = Header(default=None)) -> None:
    if TOKEN and authorization != f"Bearer {TOKEN}":
        raise HTTPException(status_code=401, detail="bad token")


@app.get("/health")
def health():
    return {"ok": True, "tts": "kokoro-82m-fp32", "stt": f"faster-whisper-{WHISPER_MODEL}-{WHISPER_COMPUTE}", "threads": {"tts": TTS_THREADS, "stt": STT_THREADS}}


@app.get("/voices", dependencies=[Depends(auth)])
def voices():
    return {"voices": VOICES}


class TtsIn(BaseModel):
    text: str = Field(min_length=1, max_length=MAX_TEXT)
    voice: str = "af_heart"
    speed: float = Field(default=1.0, ge=0.5, le=2.0)


def _wav(samples: np.ndarray, rate: int) -> bytes:
    pcm = (np.clip(samples, -1.0, 1.0) * 32767.0).astype("<i2").tobytes()
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(pcm)
    return buf.getvalue()


@app.post("/tts", dependencies=[Depends(auth)])
async def synth(body: TtsIn):
    voice = body.voice if body.voice in VOICES else "af_heart"
    lang = "en-gb" if voice.startswith("b") else "en-us"
    text = re.sub(r"\s+", " ", body.text).strip()

    def run():
        with tts_lock:
            started = time.perf_counter()
            audio, rate = tts.create(text, voice=voice, speed=body.speed, lang=lang)
            return audio, rate, time.perf_counter() - started

    audio, rate, took = await asyncio.to_thread(run)
    audio = np.nan_to_num(np.asarray(audio, dtype=np.float32))
    seconds = len(audio) / rate
    return Response(
        content=_wav(audio, rate),
        media_type="audio/wav",
        headers={"X-Speech-Engine": "kokoro", "X-Audio-Seconds": f"{seconds:.2f}", "X-Synth-Ms": str(round(took * 1000))},
    )


def _decode(data: bytes):
    """16 kHz mono WAV (what the app sends) is read directly; anything else goes through PyAV in faster-whisper."""
    if data[:4] == b"RIFF":
        with wave.open(io.BytesIO(data)) as w:
            if w.getsampwidth() == 2 and w.getnchannels() == 1 and w.getframerate() == 16000:
                return np.frombuffer(w.readframes(w.getnframes()), dtype="<i2").astype(np.float32) / 32768.0
    return io.BytesIO(data)


@app.post("/stt", dependencies=[Depends(auth)])
async def transcribe(request: Request):
    data = await request.body()
    if not data:
        raise HTTPException(status_code=400, detail="no audio")
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="audio too long")

    def run():
        with stt_lock:
            started = time.perf_counter()
            segments, info = stt.transcribe(
                _decode(data),
                language="en",
                beam_size=1,
                vad_filter=True,
                condition_on_previous_text=False,
            )
            text = " ".join(s.text.strip() for s in segments).strip()
            return text, info.duration, time.perf_counter() - started

    text, seconds, took = await asyncio.to_thread(run)
    return {"text": text, "seconds": round(seconds, 2), "ms": round(took * 1000), "engine": "whisper"}
