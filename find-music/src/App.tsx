import { useEffect, useRef, useState, type ReactNode } from 'react';
import { fetchStatus, type IdentifyResponse, type Song } from './lib/api';
import { AlertIcon, LinkIcon, MicIcon, MusicIcon, UploadIcon } from './components/Icons';
import { MicPanel } from './components/MicPanel';
import { FilePanel } from './components/FilePanel';
import { LinkPanel } from './components/LinkPanel';
import { ResultCard } from './components/ResultCard';

type Tab = 'mic' | 'file' | 'link';

const TABS: { id: Tab; label: string; icon: ReactNode }[] = [
  { id: 'mic', label: 'میکروفون', icon: <MicIcon size={18} /> },
  { id: 'file', label: 'فایل', icon: <UploadIcon size={18} /> },
  { id: 'link', label: 'لینک', icon: <LinkIcon size={18} /> },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('mic');
  const [configured, setConfigured] = useState<boolean | null>(null);
  const [result, setResult] = useState<Song | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const outcomeRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    fetchStatus().then((status) => {
      if (active) setConfigured(status.configured);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!result && !error && !info) return;
    const timer = window.setTimeout(() => {
      outcomeRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [result, error, info]);

  function begin() {
    setResult(null);
    setError(null);
    setInfo(null);
  }

  function settle(res: IdentifyResponse) {
    if (!res.ok) {
      setResult(null);
      setInfo(null);
      setError(res.message);
      return;
    }
    if (res.song) {
      setError(null);
      setInfo(null);
      setResult(res.song);
    } else {
      setResult(null);
      setError(null);
      setInfo(res.message ?? 'آهنگی شناسایی نشد.');
    }
  }

  function switchTab(next: Tab) {
    setTab(next);
    setError(null);
    setInfo(null);
  }

  return (
    <div className="app">
      <div className="backdrop" aria-hidden="true">
        <span className="blob blob-1" />
        <span className="blob blob-2" />
        <span className="blob blob-3" />
      </div>

      <main className="shell">
        <header className="hero">
          <div className="brand-mark">
            <MusicIcon size={28} />
          </div>
          <h1>Find Music</h1>
          <p className="tagline">آهنگ را پیدا کن؛ با میکروفون، فایل یا لینک ویدیو.</p>
          {configured === false && <p className="mode-chip">حالت آزمایشی • روزانه ۱۰ شناسایی</p>}
        </header>

        <nav className="tabs" role="tablist" aria-label="روش پیدا کردن آهنگ">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`tab ${tab === item.id ? 'is-active' : ''}`}
              onClick={() => switchTab(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <section className="card" role="tabpanel" aria-label={TABS.find((item) => item.id === tab)?.label}>
          {tab === 'mic' && <MicPanel onBegin={begin} onSettled={settle} />}
          {tab === 'file' && <FilePanel onBegin={begin} onSettled={settle} />}
          {tab === 'link' && <LinkPanel onBegin={begin} onSettled={settle} demo={configured === false} />}
        </section>

        <div ref={outcomeRef} className="outcome">
          {result && <ResultCard song={result} />}
          {error && (
            <div className="notice notice-error" role="alert">
              <span className="notice-icon">
                <AlertIcon size={20} />
              </span>
              <p>{error}</p>
            </div>
          )}
          {info && (
            <div className="notice notice-info" role="status">
              <span className="notice-icon">
                <MusicIcon size={20} />
              </span>
              <p>{info}</p>
            </div>
          )}
        </div>

        <footer className="footer">
          <p>
            صدا برای شناسایی به سرویس AudD فرستاده می‌شود. دانلود مستقیم آهنگ کامل ممکن نیست؛ پیش‌نمایش ۳۰ ثانیه‌ای و
            لینک سرویس‌های رسمی در دسترس است.
          </p>
        </footer>
      </main>
    </div>
  );
}
