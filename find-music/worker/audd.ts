/**
 * AudD music recognition client.
 * Docs: https://docs.audd.io/
 *
 * The standard endpoint analyses the first 12 seconds of the audio we send,
 * accepts files up to 10 MB, and returns one best match.
 */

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
  source: string;
}

export type IdentifyResult =
  | { ok: true; song: Song | null; message?: string }
  | { ok: false; code: string; message: string };

type AuddJson = Record<string, any>;

export interface AuddResponse {
  status?: string;
  result?: AuddJson | null;
  error?: { error_code?: number; error_message?: string };
}

const AUDD_ENDPOINT = 'https://api.audd.io/';
const RETURN_FIELDS = 'apple_music,spotify,deezer';

export function resolveToken(env: { AUDD_API_TOKEN?: string }): string {
  const token = (env.AUDD_API_TOKEN ?? '').trim();
  return token || 'test';
}

export function isTestToken(token: string): boolean {
  return token === 'test';
}

async function parseJson(res: Response): Promise<AuddResponse> {
  try {
    return (await res.json()) as AuddResponse;
  } catch {
    return { status: 'error', error: { error_code: 100, error_message: `Unexpected response (HTTP ${res.status})` } };
  }
}

export async function recognizeByFile(
  token: string,
  data: Blob,
  filename: string,
  contentType?: string,
): Promise<AuddResponse> {
  const form = new FormData();
  form.append('api_token', token);
  form.append('return', RETURN_FIELDS);
  form.append('market', 'us');
  if (contentType && data.type !== contentType) {
    form.append('file', new Blob([data], { type: contentType }), filename);
  } else {
    form.append('file', data, filename);
  }
  const res = await fetch(AUDD_ENDPOINT, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(40000),
  });
  return parseJson(res);
}

export async function recognizeByUrl(token: string, url: string): Promise<AuddResponse> {
  const form = new FormData();
  form.append('api_token', token);
  form.append('return', RETURN_FIELDS);
  form.append('market', 'us');
  form.append('url', url);
  const res = await fetch(AUDD_ENDPOINT, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(40000),
  });
  return parseJson(res);
}

function textOrNull(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export function normalizeSong(r: AuddJson, source: string): Song {
  const am = (r.apple_music ?? null) as AuddJson | null;
  const sp = (r.spotify ?? null) as AuddJson | null;
  const dz = (r.deezer ?? null) as AuddJson | null;

  const artworkTemplate = textOrNull(am?.artwork?.url);
  const artwork =
    artworkTemplate?.replace('{w}x{h}', '600x600') ??
    textOrNull(sp?.album?.images?.[0]?.url) ??
    textOrNull(dz?.album?.cover_xl) ??
    null;

  const previewUrl =
    textOrNull(am?.previews?.[0]?.url) ??
    textOrNull(sp?.preview_url) ??
    textOrNull(dz?.preview) ??
    null;

  return {
    artist: textOrNull(r.artist),
    title: textOrNull(r.title),
    album: textOrNull(r.album),
    releaseDate: textOrNull(r.release_date),
    label: textOrNull(r.label),
    timecode: textOrNull(r.timecode),
    songLink: textOrNull(r.song_link),
    artwork,
    previewUrl,
    links: {
      spotify: textOrNull(sp?.external_urls?.spotify),
      appleMusic: textOrNull(am?.url),
      deezer: textOrNull(dz?.link),
    },
    source,
  };
}

export function interpret(res: AuddResponse, source: string, usingTestToken: boolean): IdentifyResult {
  if (res.status === 'success') {
    if (!res.result) {
      return {
        ok: true,
        song: null,
        message: 'صدا بررسی شد، اما آهنگی شناسایی نشد. صدای واضح‌تری از آهنگ در حال پخش بفرست.',
      };
    }
    return { ok: true, song: normalizeSong(res.result, source) };
  }

  const code = res.error?.error_code ?? 0;

  if (code === 900 || code === 903) {
    return {
      ok: false,
      code: 'invalid_token',
      message: 'کلید سرویس تشخیص آهنگ نامعتبر است. مقدار AUDD_API_TOKEN را در تنظیمات سایت بررسی کن.',
    };
  }
  if (code === 901 || code === 902) {
    return {
      ok: false,
      code: 'quota',
      message: 'سهمیه درخواست‌های شناسایی تمام شده است. کمی بعد یا با کلید رایگان AudD دوباره تلاش کن.',
    };
  }
  if (code === 19) {
    if (usingTestToken) {
      return {
        ok: false,
        code: 'quota',
        message: 'حالت آزمایشی تمام شد یا سهمیه امروز به پایان رسید. فردا دوباره امتحان کن یا کلید رایگان AudD را ثبت کن.',
      };
    }
    return {
      ok: false,
      code: 'failed',
      message: 'سرویس تشخیص نتوانست این مورد را پردازش کند. دوباره تلاش کن یا فایل را در تب «فایل» بارگذاری کن.',
    };
  }
  if (code === 600 || code === 601 || code === 602) {
    return {
      ok: false,
      code: 'link_unreadable',
      message: 'نتوانستیم صدای این لینک را بخوانیم. ممکن است ویدیو خصوصی، حذف‌شده یا محدود باشد. ویدیو را ذخیره کن و از تب «فایل» استفاده کن.',
    };
  }
  if (code === 700 || code === 701 || code === 702) {
    return { ok: false, code: 'no_file', message: 'فایلی برای شناسایی دریافت نشد. دوباره تلاش کن.' };
  }
  if (code === 400) {
    return { ok: false, code: 'file_too_large', message: 'حجم فایل بیشتر از حد مجاز است. یک تکه ۱۲ ثانیه‌ای بفرست.' };
  }
  if (code === 500) {
    return { ok: false, code: 'invalid_audio', message: 'فایل صوتی معتبر نبود. فایل یا لینک دیگری امتحان کن.' };
  }
  if (code === 300) {
    return { ok: false, code: 'too_short', message: 'صدا خیلی کوتاه یا نامفهوم بود. کمی بلندتر ضبط کن.' };
  }
  return { ok: false, code: 'failed', message: 'سرویس تشخیص آهنگ را شناسایی نکرد. دوباره تلاش کن.' };
}
