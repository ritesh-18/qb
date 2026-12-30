import { useState } from 'react';
import { Loader2, Mic, Volume2 } from 'lucide-react';
import { Button } from '@/components/ui';
import { useVoice, voice } from '@/lib/voice/engine';
import { cn } from '@/lib/utils';

const ENGINE: Record<string, string> = { kokoro: 'Kokoro (our server)', polly: 'Amazon Polly (fallback)', whisper: 'Whisper (our server)', transcribe: 'Amazon Transcribe (fallback)', mock: 'test mode' };

/** Lets the candidate check speaker and mic before the interview. Speech runs on the server. */
export function VoiceSetup({ voiceId, rate, compact }: { voiceId: string; rate: number; compact?: boolean }) {
  const v = useVoice();
  const [heard, setHeard] = useState<string | null>(null);
  const [testing, setTesting] = useState<'speaker' | 'mic' | null>(null);

  const testSpeaker = async () => {
    setTesting('speaker');
    await voice.unlock();
    const s = voice.speak(voiceId, rate);
    s.push("Hi, I'm your interviewer. If you can hear me clearly, you're all set.");
    s.end();
    await s.done;
    setTesting(null);
  };

  const testMic = async () => {
    setTesting('mic');
    setHeard(null);
    await voice.unlock();
    const timer = setTimeout(() => void voice.stop().then(() => setTesting(null)), 15_000);
    await voice.startListening({
      onText: (t) => {
        clearTimeout(timer);
        setHeard(t);
        void voice.stop().then(() => setTesting(null));
      },
    });
  };

  return (
    <div className={cn('space-y-3', !compact && 'rounded-[3px] border border-border bg-card p-4')}>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => void testSpeaker()} disabled={!!testing}>
          {testing === 'speaker' ? <Loader2 className="animate-spin" /> : <Volume2 />} Test speaker
        </Button>
        <Button size="sm" variant="outline" onClick={() => void testMic()} disabled={!!testing}>
          {testing === 'mic' ? <Loader2 className="animate-spin" /> : <Mic />}{' '}
          {testing === 'mic' ? (v.userSpeaking ? 'Hearing you…' : v.transcribing ? 'Writing it down…' : 'Say a sentence…') : 'Test microphone'}
        </Button>
      </div>
      {testing === 'mic' && (
        <div className="h-[3px] w-full bg-border">
          <div className="h-full bg-brand transition-[width] duration-100" style={{ width: `${Math.round(v.level * 100)}%` }} />
        </div>
      )}
      {heard && (
        <p className="text-[14px]">
          <span className="label mr-2">Heard</span>“{heard}”
        </p>
      )}
      <p className="text-[12.5px] leading-relaxed text-muted-foreground">
        Your browser only records and plays. Speech runs on our server (Kokoro speaks, Whisper listens), with Amazon Polly and Transcribe as a fallback.
        {(v.ttsEngine || v.sttEngine) && (
          <span className="mt-1 block">
            Last used: {[v.ttsEngine && ENGINE[v.ttsEngine], v.sttEngine && ENGINE[v.sttEngine]].filter(Boolean).join(' · ')}
          </span>
        )}
      </p>
      {v.error && <p className="text-[13px] text-fail">{v.error}</p>}
    </div>
  );
}
