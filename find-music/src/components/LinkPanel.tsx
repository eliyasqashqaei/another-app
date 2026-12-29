import { useState, type FormEvent } from 'react';
import { detectPlatform, identifyLink, type IdentifyResponse, type Platform } from '../lib/api';
import { LinkIcon } from './Icons';

interface Props {
  onBegin: () => void;
  onSettled: (res: IdentifyResponse) => void;
  demo: boolean;
}

const PLATFORMS: Platform[] = ['YouTube', 'Instagram', 'TikTok', 'SoundCloud'];

export function LinkPanel({ onBegin, onSettled, demo }: Props) {
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const detected = detectPlatform(url.trim());

  async function run(event: FormEvent) {
    event.preventDefault();
    const value = url.trim();
    if (!value || busy) return;
    onBegin();
    setBusy(true);
    const res = await identifyLink(value);
    setBusy(false);
    onSettled(res);
  }

  return (
    <form className="panel" onSubmit={run}>
      <div className="link-input-wrap">
        <span className="link-input-icon">
          <LinkIcon size={20} />
        </span>
        <input
          className="link-input"
          type="url"
          inputMode="url"
          dir="ltr"
          placeholder="https://www.youtube.com/watch?v=..."
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          disabled={busy}
          aria-label="لینک ویدیو"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
      </div>

      <div className="platforms" aria-hidden="true">
        {PLATFORMS.map((platform) => (
          <span key={platform} className={`platform-chip ${detected === platform ? 'is-active' : ''}`}>
            {platform}
          </span>
        ))}
      </div>

      <button type="submit" className="btn btn-primary btn-block" disabled={!url.trim() || busy}>
        {busy ? (
          <>
            <span className="spinner" aria-hidden="true" />
            در حال بررسی ویدیو…
          </>
        ) : (
          'پیدا کردن آهنگ داخل ویدیو'
        )}
      </button>

      <ul className="tips">
        <li>لینک ویدیو را از YouTube، Instagram، TikTok یا SoundCloud بچسبان.</li>
        <li>در یوتیوب، ۱۲ ثانیه اول ویدیو بررسی می‌شود؛ ویدیوی کوتاه یا کلیپی که آهنگ از اولش شروع می‌شود بهتر است.</li>
        <li>اگر لینک خصوصی باشد یا سرویس نتواند آن را بخواند، ویدیو را ذخیره کن و در تب «فایل» بگذار.</li>
        <li>از لینک TikTok و Instagram هم صدا را از ویدیو می‌گیریم و می‌شناسیم؛ پس به کلید AudD نیاز ندارند.</li>
        {demo && <li>در حالت آزمایشی، لینک SoundCloud به کلید رایگان AudD نیاز دارد.</li>}
      </ul>
    </form>
  );
}
