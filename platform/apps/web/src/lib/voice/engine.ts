// Voice for mock interviews. The browser only records and plays; speech runs on the server:
//   speaking  - POST /api/interviews/speech/tts per sentence (Kokoro on our server, or AWS Polly)
//   listening - simple loudness-based detection finds each answer, then POST /api/interviews/speech/stt
//               with 16 kHz WAV (faster-whisper on our server, or AWS Transcribe)
// No models are downloaded to the browser.
import { useSyncExternalStore } from 'react';
import { API_BASE } from '../api';

export interface VoiceState {
  mic: 'off' | 'on' | 'denied' | 'error';
  /** Microphone is open and detection is running. */
  listening: boolean;
  /** The candidate is talking right now. */
  userSpeaking: boolean;
  /** Answers waiting to be transcribed. */
  transcribing: number;
  /** The interviewer's voice is playing (or about to). */
  speaking: boolean;
  /** Mic input level, 0..1, for the meter. */
  level: number;
  /** Which engines answered last (kokoro / polly, whisper / transcribe). */
  ttsEngine: string | null;
  sttEngine: string | null;
  error: string | null;
}

const initial: VoiceState = { mic: 'off', listening: false, userSpeaking: false, transcribing: 0, speaking: false, level: 0, ttsEngine: null, sttEngine: null, error: null };

/** Text that should never be read aloud: Markdown marks, the end token, code fences. */
export function speakable(text: string): string {
  return text
    .replace(/\[END\]/g, '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[*_#`>|]/g, '')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Splits off complete sentences from a growing buffer; returns [sentences, rest]. */
export function takeSentences(buf: string, final = false): [string[], string] {
  // A sentence ends at . ! ? or … (plus closing quotes/brackets) followed by whitespace.
  const re = /[.!?…]+["'’”)\]]*\s+/g;
  const out: string[] = [];
  let last = 0;
  for (let m = re.exec(buf); m; m = re.exec(buf)) {
    out.push(buf.slice(last, m.index + m[0].length).trim());
    last = m.index + m[0].length;
  }
  let rest = buf.slice(last);
  if (final && rest.trim()) {
    out.push(rest.trim());
    rest = '';
  }
  // Merge very short pieces ("Okay." "Sure.") into the next, so speech doesn't sound choppy.
  const merged: string[] = [];
  for (const s of out) {
    const prev = merged.at(-1);
    if (prev && prev.split(' ').length < 4) merged[merged.length - 1] = `${prev} ${s}`;
    else merged.push(s);
  }
  return [merged.filter((x) => speakable(x)), rest];
}

/** Drops recogniser noise ("[BLANK_AUDIO]", "(coughs)", a lone "um") and tidies spacing. */
export function cleanTranscript(t: string): string {
  const s = t.replace(/\[[^\]]*\]|\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (!s || /^(um+|uh+|hmm+|mm+|ah+|you|thank you)[.!?]?$/i.test(s)) return '';
  return s;
}

/** 16 kHz mono 16-bit WAV from float samples recorded at `rate`. */
export function toWav16k(chunks: Float32Array[], rate: number): Blob {
  const total = chunks.reduce((n, c) => n + c.length, 0);
  const flat = new Float32Array(total);
  let o = 0;
  for (const c of chunks) {
    flat.set(c, o);
    o += c.length;
  }
  const ratio = rate / 16_000;
  const n = Math.floor(total / ratio);
  const out = new DataView(new ArrayBuffer(44 + n * 2));
  const str = (at: number, s: string) => [...s].forEach((ch, i) => out.setUint8(at + i, ch.charCodeAt(0)));
  str(0, 'RIFF');
  out.setUint32(4, 36 + n * 2, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  out.setUint32(16, 16, true);
  out.setUint16(20, 1, true);
  out.setUint16(22, 1, true);
  out.setUint32(24, 16_000, true);
  out.setUint32(28, 32_000, true);
  out.setUint16(32, 2, true);
  out.setUint16(34, 16, true);
  str(36, 'data');
  out.setUint32(40, n * 2, true);
  // Average each window of `ratio` input samples (a simple low-pass) into one output sample.
  for (let i = 0; i < n; i++) {
    const a = Math.floor(i * ratio);
    const b = Math.min(total, Math.max(a + 1, Math.floor((i + 1) * ratio)));
    let sum = 0;
    for (let j = a; j < b; j++) sum += flat[j]!;
    const v = Math.max(-1, Math.min(1, sum / (b - a)));
    out.setInt16(44 + i * 2, Math.round(v * 32767), true);
  }
  return new Blob([out.buffer], { type: 'audio/wav' });
}

/** 5 ms fade in and out, so sentences never click where they start or join. */
function fade(b: AudioBuffer) {
  const n = Math.min(Math.floor(b.sampleRate * 0.005), b.length >> 2);
  for (let c = 0; c < b.numberOfChannels; c++) {
    const d = b.getChannelData(c);
    for (let i = 0; i < n; i++) {
      const g = i / n;
      d[i]! *= g;
      d[d.length - 1 - i]! *= g;
    }
  }
}

export interface Speech {
  push(delta: string): void;
  end(): void;
  cancel(): void;
  done: Promise<void>;
}

type Listener = { onStart?: () => void; onText: (text: string) => void };

// Loudness-based answer detection, in 20 ms frames.
const FRAME_MS = 20;
const START_FRAMES = 3; // 60 ms above the threshold starts an answer
const END_MS = 900; // this long below it ends one
const MIN_SPEECH_MS = 350;
const MAX_SPEECH_MS = 45_000;
const PRE_ROLL_MS = 300;

const TAP = `class Tap extends AudioWorkletProcessor{process(i){const c=i[0]&&i[0][0];if(c)this.port.postMessage(c.slice(0));return true}}registerProcessor('qb-tap',Tap)`;

class VoiceEngine {
  private state: VoiceState = initial;
  private subs = new Set<() => void>();
  private ctx: AudioContext | null = null;
  private current: Speech | null = null;
  // mic
  private stream: MediaStream | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private tap: AudioWorkletNode | null = null;
  private listener: Listener | null = null;
  private paused = true;
  private pending = new Float32Array(0);
  private preRoll: Float32Array[] = [];
  private segment: Float32Array[] = [];
  private talking = false;
  private aboveFrames = 0;
  private belowMs = 0;
  private speechMs = 0;
  private noise = 0.004;
  private lastLevelAt = 0;

  subscribe = (fn: () => void) => {
    this.subs.add(fn);
    return () => this.subs.delete(fn);
  };
  getState = () => this.state;
  private set(patch: Partial<VoiceState>) {
    this.state = { ...this.state, ...patch };
    for (const s of this.subs) s();
  }

  /** Call from a click: browsers only start audio after a user gesture. */
  async unlock() {
    this.ctx ??= new AudioContext();
    if (this.ctx.state === 'suspended') await this.ctx.resume();
  }

  // ── speaking ───────────────────────────────────────────────────────────────

  private async fetchAudio(text: string, voice: string, speed: number, signal: AbortSignal): Promise<AudioBuffer | null> {
    try {
      const res = await fetch(`${API_BASE}/interviews/speech/tts`, {
        method: 'POST',
        credentials: 'include',
        signal,
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'qbank' },
        body: JSON.stringify({ text: text.slice(0, 600), voice, speed }),
      });
      if (!res.ok) {
        const msg = ((await res.json().catch(() => null)) as { message?: string } | null)?.message;
        this.set({ error: msg ?? `The interviewer's voice failed (${res.status}).` });
        return null;
      }
      this.set({ ttsEngine: res.headers.get('X-Speech-Engine') });
      return await this.ctx!.decodeAudioData(await res.arrayBuffer());
    } catch (e) {
      if ((e as Error).name !== 'AbortError') this.set({ error: "Couldn't reach the voice server." });
      return null;
    }
  }

  /**
   * Starts speaking a reply that's still streaming in: push text as it arrives, then end(). Each sentence is
   * synthesised on the server as soon as it's complete, and played back to back.
   */
  speak(voice: string, speed: number): Speech {
    this.current?.cancel();
    const ctrl = new AbortController();
    let buf = '';
    let ended = false;
    let cancelled = false;
    let playing: Promise<void> = Promise.resolve();
    const sources = new Set<AudioBufferSourceNode>();
    let resolveDone!: () => void;
    const done = new Promise<void>((r) => (resolveDone = r));
    this.set({ speaking: true });

    const finish = () => {
      if (this.current === speech) this.current = null;
      this.set({ speaking: false });
      resolveDone();
    };

    // At most two sentences are being synthesised at once (the one playing next and the one after). Sending a
    // whole reply at once queues it on the speech server, and the late sentences time out into the fallback voice.
    const AHEAD = 2;
    const queue: { text: string; audio: Promise<AudioBuffer | null> | null }[] = [];
    let next = 0; // index of the next sentence to play
    const pump = () => {
      for (let i = next; i < queue.length && i < next + AHEAD; i++) {
        if (!queue[i]!.audio) queue[i]!.audio = this.fetchAudio(queue[i]!.text, voice, speed, ctrl.signal);
      }
    };
    const enqueue = (sentences: string[]) => {
      for (const raw of sentences) {
        const text = speakable(raw);
        if (!text || !this.ctx) continue;
        const item = { text, audio: null as Promise<AudioBuffer | null> | null };
        queue.push(item);
        pump();
        playing = playing.then(async () => {
          if (cancelled || !this.ctx) return;
          pump();
          const b = await item.audio!;
          next++;
          pump(); // start the sentence after this one while this one plays
          if (cancelled || !b) return;
          fade(b);
          const src = this.ctx.createBufferSource();
          src.buffer = b;
          src.connect(this.ctx.destination);
          sources.add(src);
          await new Promise<void>((r) => {
            src.onended = () => {
              sources.delete(src);
              r();
            };
            src.start();
          });
        });
      }
    };

    const speech: Speech = {
      push: (delta) => {
        if (cancelled || ended) return;
        buf += delta;
        const [sentences, rest] = takeSentences(buf);
        buf = rest;
        enqueue(sentences);
      },
      end: () => {
        if (cancelled || ended) return;
        ended = true;
        const [sentences] = takeSentences(buf, true);
        buf = '';
        enqueue(sentences);
        void playing.then(finish);
      },
      cancel: () => {
        if (cancelled) return;
        cancelled = true;
        ctrl.abort();
        for (const s of sources) {
          try {
            s.stop();
          } catch {
            /* already stopped */
          }
        }
        finish();
      },
      done,
    };
    this.current = speech;
    return speech;
  }

  /** Stops whatever the interviewer is saying (the candidate wants to jump in). */
  interrupt() {
    this.current?.cancel();
  }

  // ── listening ──────────────────────────────────────────────────────────────

  private async transcribe(chunks: Float32Array[], rate: number) {
    this.set({ transcribing: this.state.transcribing + 1 });
    try {
      const res = await fetch(`${API_BASE}/interviews/speech/stt`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'audio/wav', 'X-Requested-With': 'qbank' },
        body: toWav16k(chunks, rate),
      });
      const j = (await res.json().catch(() => null)) as { text?: string; engine?: string; message?: string } | null;
      if (!res.ok) {
        this.set({ error: j?.message ?? `Couldn't understand that (${res.status}). You can type instead.` });
        return;
      }
      this.set({ sttEngine: j?.engine ?? null, error: null });
      const text = cleanTranscript(j?.text ?? '');
      if (text) this.listener?.onText(text);
    } catch {
      this.set({ error: "Couldn't reach the voice server. You can type instead." });
    } finally {
      this.set({ transcribing: Math.max(0, this.state.transcribing - 1) });
    }
  }

  /** One 20 ms frame of mic audio: update the meter and the start/stop detector. */
  private frame(f: Float32Array, rate: number) {
    let sum = 0;
    for (let i = 0; i < f.length; i++) sum += f[i]! * f[i]!;
    const rms = Math.sqrt(sum / f.length);
    const threshold = Math.max(0.012, this.noise * 3.5);
    const now = performance.now();
    if (now - this.lastLevelAt > 70) {
      this.lastLevelAt = now;
      this.set({ level: Math.min(1, rms * 8) });
    }

    if (!this.talking) {
      // Track the room's background noise while nobody talks.
      this.noise = this.noise * 0.97 + Math.min(rms, 0.05) * 0.03;
      this.preRoll.push(f);
      if (this.preRoll.length > PRE_ROLL_MS / FRAME_MS) this.preRoll.shift();
      this.aboveFrames = rms > threshold ? this.aboveFrames + 1 : 0;
      if (this.aboveFrames >= START_FRAMES) {
        this.talking = true;
        this.segment = [...this.preRoll];
        this.preRoll = [];
        this.belowMs = 0;
        this.speechMs = START_FRAMES * FRAME_MS;
        this.set({ userSpeaking: true });
        this.listener?.onStart?.();
      }
      return;
    }

    this.segment.push(f);
    this.speechMs += FRAME_MS;
    this.belowMs = rms < threshold * 0.7 ? this.belowMs + FRAME_MS : 0;
    if (this.belowMs >= END_MS || this.speechMs >= MAX_SPEECH_MS) {
      const seg = this.segment;
      const voiced = this.speechMs - this.belowMs;
      this.talking = false;
      this.segment = [];
      this.aboveFrames = 0;
      this.set({ userSpeaking: false });
      if (voiced >= MIN_SPEECH_MS) void this.transcribe(seg, rate);
    }
  }

  /** Opens the microphone. Each spoken answer arrives as text through `listener.onText`. */
  async startListening(listener: Listener) {
    this.listener = listener;
    this.paused = false;
    if (this.tap) {
      this.set({ listening: true });
      return;
    }
    try {
      await this.unlock();
      const ctx = this.ctx!;
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const url = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }));
      await ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      this.source = ctx.createMediaStreamSource(this.stream);
      this.tap = new AudioWorkletNode(ctx, 'qb-tap');
      const size = Math.round((ctx.sampleRate * FRAME_MS) / 1000);
      this.tap.port.onmessage = (e: MessageEvent<Float32Array>) => {
        if (this.paused) return;
        // Re-slice the worklet's 128-sample blocks into 20 ms frames.
        const joined = new Float32Array(this.pending.length + e.data.length);
        joined.set(this.pending);
        joined.set(e.data, this.pending.length);
        let off = 0;
        while (joined.length - off >= size) {
          this.frame(joined.slice(off, off + size), ctx.sampleRate);
          off += size;
        }
        this.pending = joined.slice(off);
      };
      this.source.connect(this.tap);
      // Keep the node pulling audio without playing the mic back.
      const mute = ctx.createGain();
      mute.gain.value = 0;
      this.tap.connect(mute).connect(ctx.destination);
      this.set({ mic: 'on', listening: true, error: null });
    } catch (e) {
      const denied = (e as Error).name === 'NotAllowedError';
      this.set({
        mic: denied ? 'denied' : 'error',
        listening: false,
        error: denied ? 'Microphone access was blocked. Allow it in the address bar, or type your answers.' : `Microphone error: ${(e as Error).message}`,
      });
    }
  }

  /** Stops hearing (while the interviewer talks, so it doesn't hear itself). */
  async pauseListening() {
    this.paused = true;
    this.talking = false;
    this.segment = [];
    this.preRoll = [];
    this.aboveFrames = 0;
    this.pending = new Float32Array(0);
    this.set({ listening: false, userSpeaking: false, level: 0 });
  }

  async resumeListening() {
    if (this.listener) await this.startListening(this.listener);
  }

  /** Closes the mic and stops speech. */
  async stop() {
    this.current?.cancel();
    this.listener = null;
    await this.pauseListening();
    this.tap?.disconnect();
    this.source?.disconnect();
    for (const t of this.stream?.getTracks() ?? []) t.stop();
    this.tap = null;
    this.source = null;
    this.stream = null;
    this.set({ mic: 'off' });
  }
}

export const voice = new VoiceEngine();

export function useVoice(): VoiceState {
  return useSyncExternalStore(voice.subscribe, voice.getState, voice.getState);
}
