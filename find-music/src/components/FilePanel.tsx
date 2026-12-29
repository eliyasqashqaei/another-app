import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import type { IdentifyResponse } from '../lib/api';
import { identifyFile } from '../lib/api';
import { CLIP_SECONDS, toWavClip } from '../lib/audio';
import { toFa } from '../lib/format';
import { CloseIcon, MusicIcon, UploadIcon } from './Icons';

interface Props {
  onBegin: () => void;
  onSettled: (res: IdentifyResponse, source: 'file') => void;
}

const MAX_DECODE_BYTES = 150 * 1024 * 1024;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${toFa((bytes / (1024 * 1024)).toFixed(1))} مگابایت`;
  return `${toFa(Math.max(1, Math.round(bytes / 1024)))} کیلوبایت`;
}

export function FilePanel({ onBegin, onSettled }: Props) {
  const [file, setFile] = useState<File | null>(null);
  const [startSec, setStartSec] = useState('0');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  function choose(next: File | null | undefined) {
    if (!next && inputRef.current?.files?.length) next = inputRef.current.files[0];
    if (next) setFile(next);
  }

  async function run() {
    if (!file || busy) return;
    const start = Math.max(0, Number(startSec) || 0);
    onBegin();
    setBusy(true);

    let res: IdentifyResponse;
    try {
      if (file.size > MAX_DECODE_BYTES) {
        res = {
          ok: false,
          message: 'فایل خیلی بزرگ است. یک تکه کوتاه‌تر (زیر ۱۵۰ مگابایت) انتخاب کن یا از تب میکروفون استفاده کن.',
        };
      } else {
        let wav: Blob | null = null;
        let tooLate = false;
        try {
          wav = await toWavClip(file, start, CLIP_SECONDS);
        } catch (error) {
          tooLate = error instanceof Error && error.message === 'start_too_late';
        }

        if (tooLate) {
          res = { ok: false, message: 'زمان شروع از طول فایل بیشتر است. عدد کوچک‌تری وارد کن.' };
        } else if (wav) {
          res = await identifyFile(wav, 'clip.wav', 'file');
        } else if (file.size <= MAX_UPLOAD_BYTES) {
          // The browser could not decode this file; let AudD try the original.
          res = await identifyFile(file, file.name || 'clip', 'file');
        } else {
          res = {
            ok: false,
            message: 'مرورگر نتوانست صدای این فایل را بخواند. فایل کوتاه‌تر یا با فرمت MP3، M4A یا WAV امتحان کن.',
          };
        }
      }
    } catch {
      res = { ok: false, message: 'خطایی در پردازش فایل رخ داد. دوباره تلاش کن.' };
    }

    setBusy(false);
    onSettled(res, 'file');
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDragging(false);
    choose(event.dataTransfer.files?.[0]);
  }

  function onInputChange(event: ChangeEvent<HTMLInputElement>) {
    choose(event.target.files?.[0]);
    event.target.value = '';
  }

  return (
    <div className="panel">
      <label
        className={`dropzone ${dragging ? 'is-dragging' : ''} ${file ? 'has-file' : ''}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <input
          ref={inputRef}
          className="sr-only"
          type="file"
          accept="audio/*,video/*,.mp3,.m4a,.wav,.ogg,.opus,.flac,.aac,.mp4,.mkv,.webm,.mov,.3gp"
          onChange={onInputChange}
          disabled={busy}
        />
        {file ? (
          <>
            <span className="dropzone-icon">
              <MusicIcon size={30} />
            </span>
            <span className="dropzone-title">{file.name}</span>
            <span className="dropzone-sub">{formatSize(file.size)} • برای عوض کردن فایل ضربه بزن</span>
          </>
        ) : (
          <>
            <span className="dropzone-icon">
              <UploadIcon size={32} />
            </span>
            <span className="dropzone-title">فایل صوتی یا ویدیو را اینجا بریز</span>
            <span className="dropzone-sub">یا برای انتخاب فایل ضربه بزن — MP3، M4A، WAV، MP4، WEBM و…</span>
          </>
        )}
      </label>

      {file && !busy && (
        <button type="button" className="clear-file" onClick={() => setFile(null)}>
          <CloseIcon size={15} />
          حذف فایل
        </button>
      )}

      <div className="field-row">
        <label htmlFor="start-sec">شروع بررسی از ثانیه</label>
        <input
          id="start-sec"
          type="number"
          min={0}
          step={1}
          inputMode="numeric"
          value={startSec}
          onChange={(event) => setStartSec(event.target.value)}
          disabled={busy}
          dir="ltr"
        />
      </div>
      <p className="field-hint">۱۲ ثانیه از نقطه انتخابی بررسی می‌شود. اگر آهنگ وسط ویدیو شروع می‌شود، ثانیه شروع را تغییر بده.</p>

      <button type="button" className="btn btn-primary btn-block" onClick={run} disabled={!file || busy}>
        {busy ? (
          <>
            <span className="spinner" aria-hidden="true" />
            در حال گوش دادن به فایل…
          </>
        ) : (
          'پیدا کردن آهنگ'
        )}
      </button>
    </div>
  );
}
