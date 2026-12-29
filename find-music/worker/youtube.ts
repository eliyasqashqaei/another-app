/**
 * YouTube helper.
 *
 * AudD's standard endpoint can fetch some page links directly. To make YouTube
 * work reliably (and without a paid plan), we ask YouTube's player API for the
 * audio stream of the video, download only the first few hundred kilobytes
 * (enough for the first 12 seconds AudD analyses) and send that clip as a file.
 */

const CLIENT = {
  clientName: 'ANDROID_VR',
  clientVersion: '1.60.19',
  androidSdkVersion: 32,
  osName: 'Android',
  osVersion: '12L',
  deviceMake: 'Oculus',
  deviceModel: 'Quest 3',
  hl: 'en',
  gl: 'US',
};

const CLIENT_UA =
  'com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip';

// ~35 seconds of 130 kbps audio: covers the 12 seconds AudD analyses.
const CLIP_BYTES = 600 * 1024;

interface AdaptiveFormat {
  itag?: number;
  mimeType?: string;
  bitrate?: number;
  url?: string;
}

interface PlayerResponse {
  playabilityStatus?: { status?: string; reason?: string };
  streamingData?: { adaptiveFormats?: AdaptiveFormat[] };
}

export interface AudioClip {
  bytes: Blob;
  filename: string;
  contentType: string;
}

function validId(id: string | null | undefined): string | null {
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

export function extractYouTubeId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^(www|m|music)\./, '');
  if (host === 'youtu.be') {
    return validId(url.pathname.split('/').filter(Boolean)[0]);
  }
  if (host !== 'youtube.com' && host !== 'youtube-nocookie.com') return null;
  if (url.pathname === '/watch') return validId(url.searchParams.get('v'));
  const parts = url.pathname.split('/').filter(Boolean);
  if (parts[0] && ['shorts', 'embed', 'live', 'v'].includes(parts[0])) {
    return validId(parts[1]);
  }
  return null;
}

/** Lower score is better: m4a first, then the highest quality opus/webm. */
function formatScore(format: AdaptiveFormat): number {
  const mime = format.mimeType ?? '';
  if (mime.includes('mp4')) return format.itag === 140 ? 0 : 2;
  return 10 + (format.itag === 251 ? 0 : 1);
}

export async function fetchYouTubeAudioClip(videoId: string): Promise<AudioClip | null> {
  const playerRes = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'User-Agent': CLIENT_UA,
      Origin: 'https://www.youtube.com',
    },
    body: JSON.stringify({
      context: { client: CLIENT },
      videoId,
      contentCheckOk: true,
      racyCheckOk: true,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!playerRes.ok) return null;

  const player = (await playerRes.json()) as PlayerResponse;
  const status = player.playabilityStatus?.status;
  if (status && status !== 'OK') return null;

  const formats = (player.streamingData?.adaptiveFormats ?? [])
    .filter((f): f is AdaptiveFormat & { url: string } =>
      typeof f.url === 'string' && (f.mimeType ?? '').startsWith('audio/'),
    )
    .sort((a, b) => formatScore(a) - formatScore(b));

  if (formats.length === 0) return null;

  for (const format of formats.slice(0, 3)) {
    try {
      const audioRes = await fetch(format.url, {
        headers: {
          Range: `bytes=0-${CLIP_BYTES}`,
          'User-Agent': CLIENT_UA,
          Origin: 'https://www.youtube.com',
        },
        signal: AbortSignal.timeout(20000),
      });
      if (audioRes.status !== 200 && audioRes.status !== 206) {
        console.warn('youtube audio fetch status', audioRes.status);
        continue;
      }
      const buffer = await audioRes.arrayBuffer();
      if (buffer.byteLength < 8000) continue;

      const isMp4 = (format.mimeType ?? '').includes('mp4');
      return {
        bytes: new Blob([buffer], { type: isMp4 ? 'audio/mp4' : 'audio/webm' }),
        filename: isMp4 ? 'youtube-clip.m4a' : 'youtube-clip.webm',
        contentType: isMp4 ? 'audio/mp4' : 'audio/webm',
      };
    } catch (error) {
      console.warn('youtube audio fetch failed', error);
    }
  }
  return null;
}
