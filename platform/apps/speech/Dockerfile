# qbank speech: Kokoro-82M fp32 (ONNX) + faster-whisper, CPU only.
#   docker build -t qbank-speech apps/speech
# Models are baked into the image (about 1 GB), so containers start without downloading anything.
FROM python:3.11-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 MODELS_DIR=/models HF_HOME=/models/hf HF_HUB_DISABLE_TELEMETRY=1 HF_HUB_OFFLINE=0
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt

ARG KOKORO_BASE=https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0
ARG WHISPER_MODEL=small.en
RUN mkdir -p /models && \
    curl -fsSL -o /models/kokoro-v1.0.onnx "$KOKORO_BASE/kokoro-v1.0.onnx" && \
    curl -fsSL -o /models/voices-v1.0.bin "$KOKORO_BASE/voices-v1.0.bin" && \
    python -c "from faster_whisper import WhisperModel; WhisperModel('$WHISPER_MODEL', device='cpu', compute_type='int8', download_root='/models/whisper')"
ENV WHISPER_MODEL=$WHISPER_MODEL

COPY app.py .
RUN useradd -r -u 10001 speech && chown -R speech /models
USER speech
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s CMD curl -fs http://localhost:8000/health || exit 1
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000", "--workers", "1"]
