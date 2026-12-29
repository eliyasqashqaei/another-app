export type IdentifySource = 'mic' | 'file' | 'link' | 'youtube' | 'tiktok' | 'instagram';

export interface Song {
  artist: string | null;
  title: string | null;
  album: string | null;
  releaseDate: string | null;
  label: string | null;
  timecode: string | null;
  songLink: string | null;
  artwork: string | null;
  previewUrl: string | null;
  links: {
    spotify: string | null;
    appleMusic: string | null;
    deezer: string | null;
  };
  source: IdentifySource | string;
}

export type IdentifyResponse =
  | { ok: true; song: Song | null; message?: string }
  | { ok: false; code?: string; message: string };

export interface StatusResponse {
  configured: boolean;
  provider?: string;
}

async function safeJson<T>(res: Response): Promise<T | null> {
  try {
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

const CONNECTION_ERROR = 'اتصال به سرور برقرار نشد. اینترنت را بررسی کن و دوباره تلاش کن.';

export async function fetchStatus(): Promise<StatusResponse> {
  try {
    const res = await fetch('/api/status');
    const data = await safeJson<StatusResponse>(res);
    return data ?? { configured: false };
  } catch {
    return { configured: false };
  }
}

export async function identifyFile(blob: Blob, filename: string, source: IdentifySource): Promise<IdentifyResponse> {
  try {
    const form = new FormData();
    form.append('file', blob, filename);
    form.append('source', source);
    const res = await fetch('/api/recognize', { method: 'POST', body: form });
    const data = await safeJson<IdentifyResponse>(res);
    return data ?? { ok: false, message: 'پاسخ سرور خوانده نشد. دوباره تلاش کن.' };
  } catch {
    return { ok: false, message: CONNECTION_ERROR };
  }
}

export async function identifyLink(url: string): Promise<IdentifyResponse> {
  try {
    const res = await fetch('/api/recognize-link', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
    const data = await safeJson<IdentifyResponse>(res);
    return data ?? { ok: false, message: 'پاسخ سرور خوانده نشد. دوباره تلاش کن.' };
  } catch {
    return { ok: false, message: CONNECTION_ERROR };
  }
}

/** Same-origin URL that streams (or downloads) the 30-second preview. */
export function previewUrl(song: Song, options?: { download?: boolean }): string | null {
  if (!song.previewUrl) return null;
  const name = [song.artist, song.title].filter(Boolean).join(' - ') || 'find-music-preview';
  const params = new URLSearchParams({ u: song.previewUrl, name });
  if (options?.download) params.set('dl', '1');
  return `/api/preview?${params.toString()}`;
}

export function youtubeSearchUrl(song: Song): string | null {
  const query = [song.artist, song.title].filter(Boolean).join(' ').trim();
  return query ? `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}` : null;
}

export type Platform = 'YouTube' | 'Instagram' | 'TikTok' | 'SoundCloud';

export function detectPlatform(rawUrl: string): Platform | null {
  try {
    const host = new URL(rawUrl).hostname.toLowerCase().replace(/^(www|m|music)\./, '');
    if (host === 'youtu.be' || host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com')) return 'YouTube';
    if (host.endsWith('instagram.com') || host === 'instagr.am') return 'Instagram';
    if (host.endsWith('tiktok.com')) return 'TikTok';
    if (host.endsWith('soundcloud.com')) return 'SoundCloud';
  } catch {
    // Not a URL yet (the user is still typing).
  }
  return null;
}
