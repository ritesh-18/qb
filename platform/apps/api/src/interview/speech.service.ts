// Speech for mock interviews, on the server. The browser only records and plays.
//   Primary:  our speech server (apps/speech): Kokoro-82M fp32 speaks, faster-whisper listens.
//   Fallback: AWS Polly speaks, AWS Transcribe listens (same AWS credentials as Bedrock).
// Admin → Interview picks "auto" (primary, then fallback), "local" or "aws".
import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { PollyClient, SynthesizeSpeechCommand, type VoiceId, type Engine } from '@aws-sdk/client-polly';
import { StartStreamTranscriptionCommand, TranscribeStreamingClient } from '@aws-sdk/client-transcribe-streaming';
import type { InterviewSettings, SpeechHealth } from '@qbank/shared';
import { config } from '../config.js';

export interface Audio {
  data: Buffer;
  contentType: string;
  engine: 'kokoro' | 'polly' | 'mock';
}

/** Kokoro voice → the closest Polly voice (all available as neural and generative). */
const POLLY_VOICE: Record<string, VoiceId> = {
  af_heart: 'Joanna',
  af_bella: 'Danielle',
  am_michael: 'Matthew',
  am_fenrir: 'Stephen',
  bf_emma: 'Amy',
  bm_george: 'Arthur',
};

/** After a failure, skip our server for this long so each sentence doesn't wait for a timeout. */
const SKIP_MS = 30_000;

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Reads a WAV header; returns 16-bit PCM and its format. */
export function wavPcm(buf: Buffer): { pcm: Buffer; rate: number; channels: number } | null {
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') return null;
  let off = 12;
  let rate = 0;
  let channels = 0;
  let bits = 0;
  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    if (id === 'fmt ') {
      channels = buf.readUInt16LE(off + 10);
      rate = buf.readUInt32LE(off + 12);
      bits = buf.readUInt16LE(off + 22);
    } else if (id === 'data') {
      if (bits !== 16) return null;
      return { pcm: buf.subarray(off + 8, Math.min(buf.length, off + 8 + size)), rate, channels };
    }
    off += 8 + size + (size % 2);
  }
  return null;
}

/** A short silent WAV, for the mock provider. */
function silentWav(seconds = 0.3, rate = 24_000): Buffer {
  const n = Math.round(seconds * rate);
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVE', 8);
  b.write('fmt ', 12);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  return b;
}

@Injectable()
export class SpeechService {
  private readonly log = new Logger('Speech');
  private readonly s = config.speech;
  private readonly polly = new PollyClient({ region: this.s.awsRegion, maxAttempts: 2 });
  private readonly transcribe = new TranscribeStreamingClient({ region: this.s.awsRegion, maxAttempts: 2 });
  private skipLocalUntil = 0;

  private headers(json: boolean): Record<string, string> {
    const h: Record<string, string> = {};
    if (json) h['content-type'] = 'application/json';
    if (this.s.token) h.authorization = `Bearer ${this.s.token}`;
    return h;
  }

  /** Which paths to try, in order. */
  private plan(settings: InterviewSettings): ('local' | 'aws')[] {
    const localUsable = Boolean(this.s.url) && Date.now() >= this.skipLocalUntil;
    if (settings.speechProvider === 'aws') return ['aws'];
    if (settings.speechProvider === 'local') return this.s.url ? ['local'] : [];
    return localUsable ? ['local', 'aws'] : ['aws'];
  }

  private localFailed(what: string, e: unknown) {
    this.skipLocalUntil = Date.now() + SKIP_MS;
    this.log.warn(`speech server ${what} failed (${(e as Error).message}); using AWS for the next ${SKIP_MS / 1000}s`);
  }

  async tts(text: string, voice: string, speed: number, settings: InterviewSettings): Promise<Audio> {
    if (this.s.mock) return { data: silentWav(), contentType: 'audio/wav', engine: 'mock' };
    let last: unknown = null;
    for (const path of this.plan(settings)) {
      try {
        if (path === 'local') {
          const res = await fetch(`${this.s.url}/tts`, {
            method: 'POST',
            headers: this.headers(true),
            body: JSON.stringify({ text, voice, speed }),
            signal: AbortSignal.timeout(settings.speechTimeoutMs),
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return { data: Buffer.from(await res.arrayBuffer()), contentType: 'audio/wav', engine: 'kokoro' };
        }
        return await this.pollyTts(text, voice, speed, settings.pollyEngine);
      } catch (e) {
        last = e;
        if (path === 'local') this.localFailed('tts', e);
        else this.log.warn(`Polly failed: ${(e as Error).message}`);
      }
    }
    throw new ServiceUnavailableException({ statusCode: 503, message: `Speech isn't available right now${last ? ` (${(last as Error).message})` : ''}. You can type your answers.` });
  }

  private async pollyTts(text: string, voice: string, speed: number, engine: 'neural' | 'generative'): Promise<Audio> {
    const VoiceId = POLLY_VOICE[voice] ?? 'Joanna';
    const rate = Math.round(speed * 100);
    const ssml = rate === 100 ? null : `<speak><prosody rate="${rate}%">${xml(text)}</prosody></speak>`;
    const send = (Engine: Engine) =>
      this.polly.send(
        new SynthesizeSpeechCommand({ Text: ssml ?? text, TextType: ssml ? 'ssml' : 'text', VoiceId, Engine, OutputFormat: 'mp3', SampleRate: '24000' }),
        { abortSignal: AbortSignal.timeout(10_000) },
      );
    let out;
    try {
      out = await send(engine);
    } catch (e) {
      // Generative voices don't take every SSML tag or exist in every region; neural is the safe fallback.
      if (engine !== 'generative') throw e;
      out = await send('neural');
    }
    const bytes = await out.AudioStream!.transformToByteArray();
    return { data: Buffer.from(bytes), contentType: 'audio/mpeg', engine: 'polly' };
  }

  /** Audio from the browser: 16 kHz mono 16-bit WAV. */
  async stt(audio: Buffer, settings: InterviewSettings): Promise<{ text: string; engine: 'whisper' | 'transcribe' | 'mock' }> {
    if (this.s.mock) return { text: 'I would use a hash map for constant time lookups.', engine: 'mock' };
    let last: unknown = null;
    for (const path of this.plan(settings)) {
      try {
        if (path === 'local') {
          const res = await fetch(`${this.s.url}/stt`, {
            method: 'POST',
            headers: { ...this.headers(false), 'content-type': 'audio/wav' },
            body: new Uint8Array(audio),
            signal: AbortSignal.timeout(Math.max(settings.speechTimeoutMs, 8000)),
          });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const j = (await res.json()) as { text: string };
          return { text: j.text.trim(), engine: 'whisper' };
        }
        return { text: await this.transcribeAws(audio), engine: 'transcribe' };
      } catch (e) {
        last = e;
        if (path === 'local') this.localFailed('stt', e);
        else this.log.warn(`Transcribe failed: ${(e as Error).message}`);
      }
    }
    throw new ServiceUnavailableException({ statusCode: 503, message: `Speech recognition isn't available right now${last ? ` (${(last as Error).message})` : ''}. You can type your answer.` });
  }

  private async transcribeAws(wav: Buffer): Promise<string> {
    const p = wavPcm(wav);
    if (!p || p.channels !== 1) throw new Error('expected 16-bit mono WAV');
    const pcm = p.pcm;
    async function* chunks() {
      // ~100 ms per event, the size Transcribe recommends.
      const step = Math.round(p!.rate / 10) * 2;
      for (let i = 0; i < pcm.length; i += step) yield { AudioEvent: { AudioChunk: new Uint8Array(pcm.subarray(i, i + step)) } };
    }
    const out = await this.transcribe.send(
      new StartStreamTranscriptionCommand({ LanguageCode: 'en-US', MediaEncoding: 'pcm', MediaSampleRateHertz: p.rate, AudioStream: chunks() }),
      { abortSignal: AbortSignal.timeout(30_000) },
    );
    const parts: string[] = [];
    for await (const ev of out.TranscriptResultStream ?? []) {
      for (const r of ev.TranscriptEvent?.Transcript?.Results ?? []) {
        if (!r.IsPartial && r.Alternatives?.[0]?.Transcript) parts.push(r.Alternatives[0].Transcript);
      }
    }
    return parts.join(' ').trim();
  }

  async health(settings: InterviewSettings): Promise<SpeechHealth> {
    const local: SpeechHealth['local'] = { configured: Boolean(this.s.url), ok: false };
    if (this.s.url) {
      const t0 = Date.now();
      try {
        const res = await fetch(`${this.s.url}/health`, { signal: AbortSignal.timeout(3000) });
        const j = (await res.json()) as { ok: boolean; tts: string; stt: string };
        Object.assign(local, { ok: res.ok && j.ok, tts: j.tts, stt: j.stt, ms: Date.now() - t0 });
      } catch (e) {
        local.error = (e as Error).message;
      }
    }
    return {
      provider: settings.speechProvider,
      local,
      aws: { configured: Boolean(process.env.AWS_ACCESS_KEY_ID || process.env.AWS_PROFILE || process.env.AWS_CONTAINER_CREDENTIALS_RELATIVE_URI || process.env.AWS_WEB_IDENTITY_TOKEN_FILE || config.isProd), region: this.s.awsRegion },
      localSkippedUntil: this.skipLocalUntil > Date.now() ? new Date(this.skipLocalUntil).toISOString() : null,
    };
  }
}
