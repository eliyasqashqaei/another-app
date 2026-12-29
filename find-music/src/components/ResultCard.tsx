import { useEffect, useRef, useState } from 'react';
import type { Song } from '../lib/api';
import { previewUrl, youtubeSearchUrl } from '../lib/api';
import { toFa } from '../lib/format';
import { DownloadIcon, ExternalIcon, MusicIcon, PauseIcon, PlayIcon } from './Icons';

const SOURCE_LABELS: Record<string, string> = {
  mic: 'شناسایی با میکروفون',
  file: 'شناسایی از فایل',
  youtube: 'شناسایی از لینک یوتیوب',
  tiktok: 'شناسایی از لینک تیک‌تاک',
  instagram: 'شناسایی از لینک اینستاگرام',
  link: 'شناسایی از لینک',
};

export function ResultCard({ song }: { song: Song }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [playError, setPlayError] = useState(false);
  const [artFailed, setArtFailed] = useState(false);

  const stream = previewUrl(song);
  const download = previewUrl(song, { download: true });
  const youtube = youtubeSearchUrl(song);

  const title = song.title ?? 'عنوان نامشخص';
  const artist = song.artist ?? 'هنرمند نامشخص';
  const badge = SOURCE_LABELS[song.source] ?? 'شناسایی شد';

  useEffect(() => {
    setPlaying(false);
    setPlayError(false);
    setArtFailed(false);
    audioRef.current?.pause();
  }, [song]);

  function togglePreview() {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
      return;
    }
    setPlayError(false);
    audio
      .play()
      .then(() => setPlaying(true))
      .catch(() => {
        setPlaying(false);
        setPlayError(true);
      });
  }

  return (
    <section className="result-card" aria-live="polite">
      <div className="result-cover">
        {song.artwork && !artFailed ? (
          <img src={song.artwork} alt={`کاور ${title}`} onError={() => setArtFailed(true)} referrerPolicy="no-referrer" />
        ) : (
          <div className="cover-fallback">
            <MusicIcon size={44} />
          </div>
        )}
      </div>

      <div className="result-main">
        <span className="result-badge">{badge}</span>
        <h2 className="result-title">{title}</h2>
        <p className="result-artist">{artist}</p>

        <ul className="result-meta">
          {song.album && (
            <li>
              <span>آلبوم</span>
              {song.album}
            </li>
          )}
          {song.releaseDate && (
            <li>
              <span>انتشار</span>
              {toFa(song.releaseDate)}
            </li>
          )}
          {song.label && (
            <li>
              <span>ناشر</span>
              {song.label}
            </li>
          )}
        </ul>

        {stream && (
          <div className="preview-row">
            <button
              type="button"
              className="play-btn"
              onClick={togglePreview}
              aria-label={playing ? 'توقف پیش‌نمایش' : 'پخش پیش‌نمایش'}
            >
              {playing ? <PauseIcon size={18} /> : <PlayIcon size={18} />}
            </button>
            <div className="preview-text">
              <strong>پیش‌نمایش ۳۰ ثانیه‌ای</strong>
              <span>{playError ? 'پخش در مرورگر ممکن نشد؛ می‌توانی دانلودش کنی.' : playing ? 'در حال پخش…' : 'برای شنیدن کلیک کن'}</span>
            </div>
            <audio ref={audioRef} src={stream} preload="none" onEnded={() => setPlaying(false)} onPause={() => setPlaying(false)} />
          </div>
        )}

        <div className="result-actions">
          {download && (
            <a className="action-btn action-download" href={download} download>
              <DownloadIcon size={17} />
              دانلود پیش‌نمایش ۳۰ ثانیه
            </a>
          )}
          {song.links.spotify && (
            <a className="action-btn action-spotify" href={song.links.spotify} target="_blank" rel="noreferrer">
              <ExternalIcon size={15} />
              Spotify
            </a>
          )}
          {song.links.appleMusic && (
            <a className="action-btn action-apple" href={song.links.appleMusic} target="_blank" rel="noreferrer">
              <ExternalIcon size={15} />
              Apple Music
            </a>
          )}
          {song.links.deezer && (
            <a className="action-btn action-deezer" href={song.links.deezer} target="_blank" rel="noreferrer">
              <ExternalIcon size={15} />
              Deezer
            </a>
          )}
          {youtube && (
            <a className="action-btn action-youtube" href={youtube} target="_blank" rel="noreferrer">
              جستجو در یوتیوب
            </a>
          )}
          {song.songLink && (
            <a className="action-btn action-neutral" href={song.songLink} target="_blank" rel="noreferrer">
              صفحه آهنگ
            </a>
          )}
        </div>

        {song.timecode && <p className="result-foot">لحظه تشخیص در آهنگ اصلی: {toFa(song.timecode)}</p>}
      </div>
    </section>
  );
}
