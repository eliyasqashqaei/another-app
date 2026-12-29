/**
 * TikTok and Instagram helpers.
 *
 * The free AudD "test" token can only recognise uploaded files, not page links.
 * So, like the YouTube path, we get the sound ourselves and upload it:
 *
 * - TikTok: read the public video page JSON, take the sound track
 *   (`music.playUrl`, a small M4A file). If that is missing, take the audio
 *   track out of the video MP4.
 * - Instagram: read the public post page as a search engine crawler. Public
 *   reels/posts expose their MP4 there; we fetch the start of it and take the
 *   AAC audio track out (see mp4a.ts).
 *
 * Both platforms change their pages often and may block server requests. When
 * that happens these helpers return null and the page falls back to the
 * "upload a file" tab.
 */

import type { AudioClip } from './youtube';
import { extractAac } from './mp4a';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const GOOGLEBOT_UA = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

// First 6 MB of the video file: a few extra seconds of video data, well under
// AudD's 10 MB upload limit, and enough to reach the first 12 seconds of audio.
const MAX_MP4_BYTES = 6 * 1024 * 1024;
const MAX_AUDIO_BYTES = 9 * 1024 * 1024;

export function isTikTokHost(host: string): boolean {
  return host === 'tiktok.com' || host.endsWith('.tiktok.com');
}

export function isInstagramHost(host: string): boolean {
  const bare = host.replace(/^(www|m)\./, '');
  return bare === 'instagram.com' || bare.endsWith('.instagram.com') || bare === 'instagr.am' || bare.endsWith('.instagr.am');
}

function aacClip(bytes: Uint8Array, filename: string): AudioClip | null {
  const result = extractAac(bytes);
  // Under ~3 seconds there is usually not enough sound to recognise.
  if (!result || result.seconds < 3) return null;
  return {
    bytes: new Blob([result.data], { type: 'audio/aac' }),
    filename,
    contentType: 'audio/aac',
  };
}

/* ------------------------------- TikTok ------------------------------- */

export function extractTikTokId(url: URL): string | null {
  const match = url.pathname.match(/\/(?:video|v)\/(\d{6,})/);
  return match ? match[1] : null;
}

function isTikTokShortLink(url: URL): boolean {
  const host = url.hostname.toLowerCase();
  return (
    host === 'vm.tiktok.com' ||
    host === 'vt.tiktok.com' ||
    host === 'vm.tiktokv.com' ||
    /^\/t\/[A-Za-z0-9]+/.test(url.pathname)
  );
}

async function resolveTikTokId(url: URL): Promise<string | null> {
  const direct = extractTikTokId(url);
  if (direct) return direct;
  if (!isTikTokShortLink(url)) return null;
  try {
    // Short share links (vm.tiktok.com/... , tiktok.com/t/...) redirect to the
    // full video URL, which carries the numeric video id.
    const res = await fetch(url.toString(), {
      headers: { 'User-Agent': BROWSER_UA, Accept: 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(12000),
    });
    return extractTikTokId(new URL(res.url));
  } catch (error) {
    console.warn('tiktok short link failed', error);
    return null;
  }
}

function cookiesFrom(res: Response): string {
  const cookies: string[] = [];
  try {
    // getSetCookie() exists on Workers and recent Node runtimes.
    const headers = res.headers as Headers & { getSetCookie?: () => string[] };
    const values = headers.getSetCookie ? headers.getSetCookie() : [];
    for (const value of values) {
      const first = value.split(';')[0].trim();
      if (first) cookies.push(first);
    }
  } catch {
    // No cookie support: media requests still work most of the time.
  }
  return cookies.join('; ');
}

interface TikTokItem {
  music?: { playUrl?: unknown };
  video?: { playAddr?: unknown; downloadAddr?: unknown };
}

export async function fetchTikTokAudioClip(target: URL): Promise<AudioClip | null> {
  const id = await resolveTikTokId(target);
  if (!id) return null;

  // Any handle works in the page address; the video id is what matters.
  const pageRes = await fetch(`https://www.tiktok.com/@/video/${id}`, {
    headers: {
      'User-Agent': BROWSER_UA,
      Accept: 'text/html,application/xhtml+xml',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!pageRes.ok) {
    console.warn('tiktok page status', pageRes.status);
    return null;
  }
  const html = await pageRes.text();
  const cookie = cookiesFrom(pageRes);

  let item: TikTokItem | null = null;
  try {
    const match = html.match(/<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/);
    if (match) {
      const data = JSON.parse(match[1]) as Record<string, any>;
      item = (data?.__DEFAULT_SCOPE__?.['webapp.video-detail']?.itemInfo?.itemStruct ?? null) as TikTokItem | null;
    }
  } catch (error) {
    console.warn('tiktok page json failed', error);
  }
  if (!item) return null;

  const mediaHeaders: Record<string, string> = {
    'User-Agent': BROWSER_UA,
    Referer: 'https://www.tiktok.com/',
    Origin: 'https://www.tiktok.com',
  };
  if (cookie) mediaHeaders.Cookie = cookie;

  // Preferred: the sound track of the video (audio-only M4A, usually tiny).
  const musicUrl = typeof item.music?.playUrl === 'string' ? item.music.playUrl : null;
  if (musicUrl) {
    try {
      const res = await fetch(musicUrl, { headers: mediaHeaders, signal: AbortSignal.timeout(15000) });
      if (res.ok) {
        const buffer = await res.arrayBuffer();
        if (buffer.byteLength >= 8000 && buffer.byteLength <= MAX_AUDIO_BYTES) {
          return {
            bytes: new Blob([buffer], { type: 'audio/mp4' }),
            filename: 'tiktok-sound.m4a',
            contentType: 'audio/mp4',
          };
        }
      } else {
        console.warn('tiktok sound status', res.status);
      }
    } catch (error) {
      console.warn('tiktok sound fetch failed', error);
    }
  }

  // Fallback: pull the audio track out of the video MP4.
  const videoUrls = [item.video?.playAddr, item.video?.downloadAddr].filter(
    (value): value is string => typeof value === 'string' && value.length > 0,
  );
  for (const videoUrl of videoUrls) {
    try {
      const res = await fetch(videoUrl, {
        headers: { ...mediaHeaders, Range: `bytes=0-${MAX_MP4_BYTES - 1}` },
        signal: AbortSignal.timeout(20000),
      });
      if (res.status !== 200 && res.status !== 206) {
        console.warn('tiktok video status', res.status);
        continue;
      }
      const clip = aacClip(new Uint8Array(await res.arrayBuffer()), 'tiktok-clip.aac');
      if (clip) return clip;
    } catch (error) {
      console.warn('tiktok video fetch failed', error);
    }
  }
  return null;
}

/* ------------------------------ Instagram ----------------------------- */

export function extractInstagramShortcode(url: URL): string | null {
  const match = url.pathname.match(/\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]{5,})/);
  return match ? match[1] : null;
}

function extractInstagramVideoUrls(html: string): string[] {
  const urls: string[] = [];
  const key = '"video_versions":[';
  let from = 0;
  while (urls.length < 4) {
    const at = html.indexOf(key, from);
    if (at === -1) break;
    const chunk = html.slice(at, at + 4000);
    const re = /"url":"(https:[^"]+)"/g;
    let match: RegExpExecArray | null;
    while ((match = re.exec(chunk))) {
      const url = match[1].replace(/\\\//g, '/').replace(/\\u0026/g, '&');
      if (!urls.includes(url)) urls.push(url);
    }
    from = at + key.length;
  }
  return urls;
}

export async function fetchInstagramAudioClip(target: URL): Promise<AudioClip | null> {
  const shortcode = extractInstagramShortcode(target);
  if (!shortcode) return null;

  // Public posts render their media URLs for search engine crawlers.
  const pageRes = await fetch(`https://www.instagram.com/reel/${shortcode}/`, {
    headers: {
      'User-Agent': GOOGLEBOT_UA,
      Accept: 'text/html,application/xhtml+xml',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    signal: AbortSignal.timeout(15000),
  });
  if (!pageRes.ok) {
    console.warn('instagram page status', pageRes.status);
    return null;
  }
  const urls = extractInstagramVideoUrls(await pageRes.text());
  if (urls.length === 0) return null;

  for (const videoUrl of urls.slice(0, 3)) {
    try {
      const res = await fetch(videoUrl, {
        headers: {
          'User-Agent': GOOGLEBOT_UA,
          Referer: 'https://www.instagram.com/',
          Range: `bytes=0-${MAX_MP4_BYTES - 1}`,
        },
        signal: AbortSignal.timeout(20000),
      });
      if (res.status !== 200 && res.status !== 206) {
        console.warn('instagram media status', res.status);
        continue;
      }
      const clip = aacClip(new Uint8Array(await res.arrayBuffer()), 'instagram-clip.aac');
      if (clip) return clip;
    } catch (error) {
      console.warn('instagram media fetch failed', error);
    }
  }
  return null;
}
