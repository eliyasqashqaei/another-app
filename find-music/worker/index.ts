import {
  interpret,
  isTestToken,
  recognizeByFile,
  recognizeByUrl,
  resolveToken,
} from './audd';
import { extractYouTubeId, fetchYouTubeAudioClip, type AudioClip } from './youtube';
import {
  fetchInstagramAudioClip,
  fetchTikTokAudioClip,
  isInstagramHost,
  isTikTokHost,
} from './social';

export interface Env {
  /** AudD API token. Optional: without it the public "test" token is used (10 requests/day). */
  AUDD_API_TOKEN?: string;
  /** Static assets, provided by Cloudflare / Sites. */
  ASSETS: Fetcher;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;

const LINK_HOSTS = [
  'youtube.com',
  'youtu.be',
  'youtube-nocookie.com',
  'instagram.com',
  'instagr.am',
  'tiktok.com',
  'soundcloud.com',
  'twitter.com',
  'x.com',
];

const PREVIEW_HOSTS = [
  'audio-ssl.itunes.apple.com',
  '.itunes.apple.com',
  '.apple.com',
  '.mzstatic.com',
  '.scdn.co',
  '.dzcdn.net',
];

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function fail(code: string, message: string, status = 200): Response {
  return json({ ok: false, code, message }, status);
}

function hostMatches(host: string, patterns: string[]): boolean {
  return patterns.some((pattern) =>
    pattern.startsWith('.') ? host.endsWith(pattern) : host === pattern || host.endsWith(`.${pattern}`),
  );
}

async function handleRecognize(request: Request, env: Env): Promise<Response> {
  const contentType = (request.headers.get('content-type') ?? '').toLowerCase();
  if (!contentType.includes('multipart/form-data')) {
    return fail('bad_request', 'درخواست نامعتبر است.', 400);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail('bad_request', 'فایل ارسالی خوانده نشد. دوباره تلاش کن.', 400);
  }

  // workers-types types FormData.get() as string | null, but uploaded files come back as File.
  const entry = form.get('file') as unknown as File | string | null;
  if (entry === null || typeof entry === 'string' || entry.size === 0) {
    return fail('no_file', 'فایلی برای شناسایی نفرستادی.', 400);
  }
  const file = entry;
  if (file.size > MAX_FILE_BYTES) {
    return fail('file_too_large', 'حجم فایل بیشتر از ۱۰ مگابایت است. یک تکه کوتاه‌تر بفرست.', 413);
  }

  const source = typeof form.get('source') === 'string' ? String(form.get('source')) : 'file';
  const token = resolveToken(env);

  try {
    const res = await recognizeByFile(token, file, file.name || 'clip.wav', file.type);
    return json(interpret(res, source, isTestToken(token)));
  } catch (error) {
    console.error('audd file recognition failed', error);
    return fail('upstream_error', 'ارتباط با سرویس تشخیص آهنگ برقرار نشد. کمی بعد دوباره تلاش کن.', 502);
  }
}

async function handleLink(request: Request, env: Env): Promise<Response> {
  const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
  const raw = typeof body?.url === 'string' ? body.url.trim() : '';
  if (!raw) return fail('bad_url', 'لینک ویدیو را وارد کن.', 400);

  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return fail('bad_url', 'لینک معتبر نیست. یک آدرس کامل با https:// بفرست.', 400);
  }
  if (target.protocol !== 'https:' && target.protocol !== 'http:') {
    return fail('bad_url', 'فقط لینک‌های http یا https پشتیبانی می‌شوند.', 400);
  }

  const host = target.hostname.toLowerCase();
  if (!hostMatches(host, LINK_HOSTS)) {
    return fail(
      'unsupported_link',
      'این لینک پشتیبانی نمی‌شود. لینک YouTube، Instagram، TikTok یا SoundCloud بفرست.',
      400,
    );
  }

  const token = resolveToken(env);
  const usingTest = isTestToken(token);
  const videoId = extractYouTubeId(target);

  if (videoId) {
    // Preferred path: grab the first seconds of the audio stream ourselves and
    // send them to AudD as a file. Works with the free test token too.
    try {
      const clip = await fetchYouTubeAudioClip(videoId);
      if (clip) {
        const res = await recognizeByFile(token, clip.bytes, clip.filename, clip.contentType);
        return json(interpret(res, 'youtube', usingTest));
      }
      console.warn('youtube clip unavailable for', videoId);
    } catch (error) {
      console.warn('youtube fallback failed', error);
    }

    if (usingTest) {
      return fail(
        'link_unreadable',
        'نتوانستیم صدای این ویدیوی یوتیوب را بگیریم. ممکن است ویدیو خصوصی یا محدود باشد. ویدیو را ذخیره کن و از تب «فایل» استفاده کن.',
      );
    }
  } else if (isTikTokHost(host) || isInstagramHost(host)) {
    // TikTok and Instagram: get the sound of the video ourselves, then send it
    // to AudD as a file. This works with the free test token too.
    const tikTok = isTikTokHost(host);
    let clip: AudioClip | null = null;
    try {
      clip = tikTok ? await fetchTikTokAudioClip(target) : await fetchInstagramAudioClip(target);
      if (!clip) console.warn(tikTok ? 'tiktok clip unavailable' : 'instagram clip unavailable');
    } catch (error) {
      console.warn(tikTok ? 'tiktok fetch failed' : 'instagram fetch failed', error);
    }

    if (clip) {
      try {
        const res = await recognizeByFile(token, clip.bytes, clip.filename, clip.contentType);
        return json(interpret(res, tikTok ? 'tiktok' : 'instagram', usingTest));
      } catch (error) {
        console.error('audd file recognition failed', error);
        return fail('upstream_error', 'ارتباط با سرویس تشخیص آهنگ برقرار نشد. کمی بعد دوباره تلاش کن.', 502);
      }
    }

    if (usingTest) {
      return fail(
        'link_unreadable',
        'نتوانستیم صدای این ویدیو را بگیریم. ممکن است ویدیو خصوصی، حذف‌شده یا برای سرور محدود باشد. ویدیو را ذخیره کن و از تب «فایل» استفاده کن.',
      );
    }
  } else if (usingTest) {
    return fail(
      'token_required',
      'برای شناسایی از لینک SoundCloud باید کلید رایگان AudD ثبت شود. اگر لینک خوانده نشد، ویدیو را ذخیره کن و از تب «فایل» استفاده کن.',
      403,
    );
  }

  try {
    const res = await recognizeByUrl(token, target.toString());
    return json(interpret(res, 'link', usingTest));
  } catch (error) {
    console.error('audd link recognition failed', error);
    return fail('upstream_error', 'ارتباط با سرویس تشخیص آهنگ برقرار نشد. کمی بعد دوباره تلاش کن.', 502);
  }
}

const PREVIEW_TYPES: Record<string, string> = {
  'audio/mpeg': 'mp3',
  'audio/mp3': 'mp3',
  'audio/wav': 'wav',
  'audio/x-wav': 'wav',
  'audio/ogg': 'ogg',
};

/** Proxies the 30-second preview of a recognised song so the browser can save it. */
async function handlePreview(url: URL): Promise<Response> {
  const raw = url.searchParams.get('u');
  if (!raw) return fail('bad_request', 'لینک پیش‌نمایش مشخص نیست.', 400);

  let media: URL;
  try {
    media = new URL(raw);
  } catch {
    return fail('bad_request', 'لینک پیش‌نمایش معتبر نیست.', 400);
  }
  if (media.protocol !== 'https:') return fail('bad_request', 'لینک پیش‌نمایش معتبر نیست.', 400);
  if (!hostMatches(media.hostname.toLowerCase(), PREVIEW_HOSTS)) {
    return fail('bad_request', 'این میزبان پیش‌نمایش مجاز نیست.', 400);
  }

  let upstream: Response;
  try {
    upstream = await fetch(media.toString(), { signal: AbortSignal.timeout(20000) });
  } catch (error) {
    console.error('preview fetch failed', error);
    return fail('upstream_error', 'دریافت پیش‌نمایش ممکن نشد. کمی بعد دوباره تلاش کن.', 502);
  }
  if (!upstream.ok || !upstream.body) {
    return fail('upstream_error', 'فایل پیش‌نمایش در دسترس نیست.', 502);
  }

  const size = Number(upstream.headers.get('content-length') ?? '0');
  if (size > 12 * 1024 * 1024) return fail('file_too_large', 'حجم پیش‌نمایش بیش از حد مجاز است.', 413);

  const contentType = (upstream.headers.get('content-type') ?? 'audio/mpeg').split(';')[0].trim().toLowerCase();
  const ext = PREVIEW_TYPES[contentType] ?? 'm4a';

  const rawName = (url.searchParams.get('name') ?? 'find-music-preview')
    .replace(/[\\/:*?"<>|\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90);
  const baseName = rawName || 'find-music-preview';
  const download = url.searchParams.get('dl') === '1';

  const headers = new Headers({
    'Content-Type': contentType,
    'Cache-Control': 'public, max-age=3600',
  });
  headers.set(
    'Content-Disposition',
    `${download ? 'attachment' : 'inline'}; filename="find-music-preview.${ext}"; filename*=UTF-8''${encodeURIComponent(`${baseName}.${ext}`)}`,
  );

  return new Response(upstream.body, { status: 200, headers });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      try {
        if (url.pathname === '/api/status' && request.method === 'GET') {
          return json({ configured: !isTestToken(resolveToken(env)), provider: 'audd' });
        }
        if (url.pathname === '/api/recognize' && request.method === 'POST') {
          return await handleRecognize(request, env);
        }
        if (url.pathname === '/api/recognize-link' && request.method === 'POST') {
          return await handleLink(request, env);
        }
        if (url.pathname === '/api/preview' && (request.method === 'GET' || request.method === 'HEAD')) {
          return await handlePreview(url);
        }
        return fail('not_found', 'این آدرس وجود ندارد.', 404);
      } catch (error) {
        console.error('api error', error);
        return fail('server_error', 'خطای غیرمنتظره در سرور رخ داد. کمی بعد دوباره تلاش کن.', 500);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
