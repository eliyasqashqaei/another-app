import { useEffect, useRef, useState } from 'react';
import type { IdentifyResponse } from '../lib/api';
import { identifyFile } from '../lib/api';
import { CLIP_SECONDS, toWavClip } from '../lib/audio';
import { toFa } from '../lib/format';
import { MicIcon, StopIcon } from './Icons';

interface Props {
  onBegin: () => void;
  onSettled: (res: IdentifyResponse, source: 'mic') => void;
}

type Phase = 'idle' | 'starting' | 'recording' | 'processing';

function pickMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? '';
}

function micErrorMessage(name: string): string {
  if (name === 'NotSupportedError') {
    return 'این مرورگر از ضبط صدا پشتیبانی نمی‌کند. مرورگر را به‌روز کن یا از تب «فایل» استفاده کن.';
  }
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'اجازه دسترسی به میکروفون داده نشد. از تنظیمات مرورگر اجازه بده و دوباره تلاش کن.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'میکروفونی پیدا نشد. اتصال میکروفون را بررسی کن.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'میکروفون در دسترس نیست؛ ممکن است برنامه دیگری از آن استفاده کند.';
  }
  return 'میکروفون شروع نشد. دوباره تلاش کن.';
}

export function MicPanel({ onBegin, onSettled }: Props) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [seconds, setSeconds] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const tickRef = useRef<number | null>(null);
  const busyRef = useRef(false);

  function clearTick() {
    if (tickRef.current !== null) {
      window.clearInterval(tickRef.current);
      tickRef.current = null;
    }
  }

  function releaseStream() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

  useEffect(() => {
    return () => {
      clearTick();
      releaseStream();
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.onstop = null;
        try {
          recorder.stop();
        } catch {
          // Already stopped.
        }
      }
    };
  }, []);

  async function finish(mimeType: string) {
    clearTick();
    releaseStream();
    const chunks = chunksRef.current;
    chunksRef.current = [];
    const blob = new Blob(chunks, { type: mimeType || 'audio/webm' });

    if (blob.size < 800) {
      busyRef.current = false;
      setPhase('idle');
      setSeconds(0);
      onSettled({ ok: false, message: 'ضبط صدا خیلی کوتاه بود. دکمه را بزن و حداقل چند ثانیه صبر کن.' }, 'mic');
      return;
    }

    setPhase('processing');
    let res: IdentifyResponse;
    try {
      // Small mono WAV: AudD only listens to the first 12 seconds anyway.
      const wav = await toWavClip(blob, 0, CLIP_SECONDS);
      res = await identifyFile(wav, 'microphone.wav', 'mic');
    } catch {
      // The browser could not decode its own recording; send the raw file.
      const isMp4 = mimeType.includes('mp4');
      res = await identifyFile(blob, isMp4 ? 'microphone.m4a' : 'microphone.webm', 'mic');
    }

    busyRef.current = false;
    setPhase('idle');
    setSeconds(0);
    onSettled(res, 'mic');
  }

  function stopRecording() {
    clearTick();
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Already stopped.
      }
    }
  }

  async function startRecording() {
    if (busyRef.current || phase !== 'idle') return;
    busyRef.current = true;
    onBegin();
    setPhase('starting');

    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        throw new DOMException('unsupported', 'NotSupportedError');
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      streamRef.current = stream;

      const mimeType = pickMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        recorderRef.current = null;
        void finish(mimeType || recorder.mimeType);
      };
      recorder.onerror = () => {
        clearTick();
        releaseStream();
        recorderRef.current = null;
        busyRef.current = false;
        setPhase('idle');
        setSeconds(0);
        onSettled({ ok: false, message: 'هنگام ضبط صدا خطایی رخ داد. دوباره تلاش کن.' }, 'mic');
      };
      recorderRef.current = recorder;
      recorder.start(250);

      setPhase('recording');
      setSeconds(0);
      const startedAt = Date.now();
      tickRef.current = window.setInterval(() => {
        const elapsed = (Date.now() - startedAt) / 1000;
        if (elapsed >= CLIP_SECONDS) {
          setSeconds(CLIP_SECONDS);
          stopRecording();
        } else {
          setSeconds(elapsed);
        }
      }, 100);
    } catch (error) {
      clearTick();
      releaseStream();
      busyRef.current = false;
      setPhase('idle');
      const name = error instanceof DOMException ? error.name : '';
      onSettled({ ok: false, message: micErrorMessage(name) }, 'mic');
    }
  }

  const isRecording = phase === 'recording';
  const isBusy = phase === 'starting' || phase === 'processing';

  return (
    <div className="panel">
      <div className={`mic-stage ${isRecording ? 'is-recording' : ''}`}>
        <button
          type="button"
          className="mic-button"
          onClick={isRecording ? stopRecording : startRecording}
          disabled={isBusy}
          aria-label={isRecording ? 'توقف ضبط و شناسایی آهنگ' : 'شروع ضبط صدا'}
        >
          {isRecording ? (
            <StopIcon size={34} />
          ) : isBusy ? (
            <span className="spinner spinner-lg" aria-hidden="true" />
          ) : (
            <MicIcon size={44} />
          )}
        </button>
        {isRecording && (
          <div className="mic-progress" aria-hidden="true">
            <span style={{ width: `${Math.min(100, (seconds / CLIP_SECONDS) * 100)}%` }} />
          </div>
        )}
      </div>

      <div className="mic-status" aria-live="polite">
        {phase === 'idle' && (
          <>
            <h2>آماده‌ای؟ دکمه میکروفون را بزن</h2>
            <p>آهنگ را نزدیک گوشی پخش کن تا گوش بدهد و پیدایش کند.</p>
          </>
        )}
        {phase === 'starting' && (
          <>
            <h2>در حال دسترسی به میکروفون…</h2>
            <p>اگر مرورگر اجازه خواست، «اجازه دادن» را انتخاب کن.</p>
          </>
        )}
        {phase === 'recording' && (
          <>
            <h2>
              در حال گوش دادن… {toFa(seconds.toFixed(1))} از {toFa(CLIP_SECONDS)} ثانیه
            </h2>
            <p>می‌توانی همین حالا ضبط را متوقف کنی تا شناسایی شروع شود.</p>
          </>
        )}
        {phase === 'processing' && (
          <>
            <h2>در حال پیدا کردن آهنگ…</h2>
            <p>چند لحظه صبر کن.</p>
          </>
        )}
      </div>

      <ul className="tips">
        <li>ضبط بعد از ۱۲ ثانیه خودش متوقف می‌شود.</li>
        <li>هرچه صدای آهنگ واضح‌تر و بلندتر باشد، نتیجه دقیق‌تر است.</li>
        <li>سرویس تشخیص روی صدای اصلی آهنگ بهترین نتیجه را می‌دهد؛ زمزمه ممکن است شناسایی نشود.</li>
      </ul>
    </div>
  );
}
