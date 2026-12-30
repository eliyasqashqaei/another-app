package com.eliyas.findmusic

import android.content.Context
import android.net.Uri
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.TimeUnit

/**
 * Link helpers: get the sound of a TikTok, Instagram or YouTube link as a local
 * file, cut it into 12-second WAV clips and send those to AudD.
 */
object Links {
    val client: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .callTimeout(90, TimeUnit.SECONDS)
        .build()

    private const val BROWSER_UA =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    private const val GOOGLEBOT_UA = "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)"
    private const val VIDEO_CLIP_BYTES = 12 * 1024 * 1024
    private const val MAX_AUDIO_BYTES = 9 * 1024 * 1024
    const val UNREADABLE = "نتوانستیم صدای این ویدیو را بگیریم. ویدیو را ذخیره کن و از تب «فایل» استفاده کن."

    private class Media(val file: File, val filename: String, val mime: String)

    /**
     * Start times to try. The first one is [first]; when a song starts later in
     * the video, two more points (a third and two thirds) are added.
     */
    fun candidateStarts(durationSec: Double, first: Double, max: Int = 3): List<Double> {
        val list = mutableListOf(first.coerceAtLeast(0.0))
        if (durationSec <= 0.0) return list
        for (frac in doubleArrayOf(0.34, 0.67)) {
            if (list.size >= max) break
            val p = durationSec * frac
            if (durationSec - p < 6.0) continue
            if (list.any { kotlin.math.abs(it - p) < 12.0 }) continue
            list.add(p)
        }
        return list
    }

    /** Returns null when the file has no audio we can decode at all. */
    suspend fun recognizeMediaFile(file: File, token: String, starts: List<Double>): IdentifyResponse? {
        var decoded = false
        var best: IdentifyResponse? = null
        for (start in starts) {
            when (val clip = AudioClip.fileToWavClip(file, start)) {
                is AudioClip.Result.Ok -> {
                    decoded = true
                    val res = AudD.recognizeByFile(token, clip.wav, "clip.wav", "audio/wav")
                    if (res.ok && res.song != null) return res
                    if (!res.ok && (res.code == "quota" || res.code == "invalid_token")) return res
                    val cur = best
                    if (cur == null || (res.ok && !cur.ok)) best = res
                }
                AudioClip.Result.TooLate -> continue
                AudioClip.Result.Failed -> break
            }
        }
        return if (decoded) best else null
    }

    /** Recognise a picked audio/video file. Returns null when the file cannot be decoded. */
    suspend fun recognizeLocalFile(context: Context, uri: Uri, token: String, startSec: Double): IdentifyResponse? {
        val duration = AudioClip.durationSeconds(context, uri)
        val starts = candidateStarts(duration, startSec)
        var decoded = false
        var tooLate = false
        var best: IdentifyResponse? = null
        for (start in starts) {
            when (val clip = AudioClip.toWavClip(context, uri, start)) {
                is AudioClip.Result.Ok -> {
                    decoded = true
                    val res = AudD.recognizeByFile(token, clip.wav, "clip.wav", "audio/wav")
                    if (res.ok && res.song != null) return res
                    if (!res.ok && (res.code == "quota" || res.code == "invalid_token")) return res
                    val cur = best
                    if (cur == null || (res.ok && !cur.ok)) best = res
                }
                AudioClip.Result.TooLate -> {
                    tooLate = true
                }
                AudioClip.Result.Failed -> break
            }
        }
        if (decoded) return best
        if (tooLate) return IdentifyResponse(ok = false, message = "زمان شروع از طول فایل بیشتر است. عدد کوچک‌تری وارد کن.")
        return null
    }

    fun download(url: String, headers: Map<String, String>, outFile: File, maxBytes: Int): Boolean {
        try {
            val builder = Request.Builder().url(url)
            for ((k, v) in headers) builder.header(k, v)
            client.newCall(builder.build()).execute().use { res ->
                if (!res.isSuccessful) return false
                val body = res.body ?: return false
                FileOutputStream(outFile).use { out ->
                    body.byteStream().use { input ->
                        val buf = ByteArray(32 * 1024)
                        var total = 0
                        while (total < maxBytes) {
                            val want = minOf(buf.size, maxBytes - total)
                            val n = input.read(buf, 0, want)
                            if (n < 0) break
                            out.write(buf, 0, n)
                            total += n
                        }
                    }
                }
            }
            return outFile.length() >= 8000
        } catch (_: Exception) {
            return false
        }
    }

    /* ------------------------------ TikTok ------------------------------ */

    private fun tiktokIdFromPath(path: String): String? =
        Regex("/(?:video|v)/(\\d{6,})").find(path)?.groupValues?.get(1)

    private fun isShortTikTok(url: String): Boolean {
        val u = try {
            java.net.URL(url)
        } catch (_: Exception) {
            return false
        }
        val host = (u.host ?: "").lowercase()
        val path = u.path ?: ""
        return host == "vm.tiktok.com" || host == "vt.tiktok.com" || host == "vm.tiktokv.com" ||
            Regex("^/t/[A-Za-z0-9]+").containsMatchIn(path)
    }

    private fun resolveTikTokId(url: String): String? {
        val path = try {
            java.net.URL(url).path ?: ""
        } catch (_: Exception) {
            return null
        }
        tiktokIdFromPath(path)?.let { return it }
        if (!isShortTikTok(url)) return null
        return try {
            val req = Request.Builder().url(url)
                .header("User-Agent", BROWSER_UA)
                .header("Accept", "text/html,application/xhtml+xml")
                .build()
            client.newCall(req).execute().use { res -> tiktokIdFromPath(res.request.url.encodedPath) }
        } catch (_: Exception) {
            null
        }
    }

    private fun fetchTikTokMedia(context: Context, url: String): Media? {
        val id = resolveTikTokId(url) ?: return null
        val pageReq = Request.Builder()
            .url("https://www.tiktok.com/@/video/$id")
            .header("User-Agent", BROWSER_UA)
            .header("Accept", "text/html,application/xhtml+xml")
            .header("Accept-Language", "en-US,en;q=0.9")
            .build()
        var html = ""
        var cookie = ""
        try {
            client.newCall(pageReq).execute().use { res ->
                if (!res.isSuccessful) return null
                html = res.body?.string() ?: return null
                cookie = res.headers.values("Set-Cookie")
                    .map { it.substringBefore(';').trim() }
                    .filter { it.isNotEmpty() }
                    .joinToString("; ")
            }
        } catch (_: Exception) {
            return null
        }
        val script = Regex("<script id=\"__UNIVERSAL_DATA_FOR_REHYDRATION__\"[^>]*>([\\s\\S]*?)</script>")
            .find(html)?.groupValues?.getOrNull(1) ?: return null
        val item = try {
            JSONObject(script).optJSONObject("__DEFAULT_SCOPE__")
                ?.optJSONObject("webapp.video-detail")
                ?.optJSONObject("itemInfo")
                ?.optJSONObject("itemStruct")
        } catch (_: Exception) {
            null
        } ?: return null

        val headers = mutableMapOf(
            "User-Agent" to BROWSER_UA,
            "Referer" to "https://www.tiktok.com/",
            "Origin" to "https://www.tiktok.com"
        )
        if (cookie.isNotEmpty()) headers["Cookie"] = cookie

        // Preferred: the sound track of the video (audio-only M4A, usually tiny).
        val musicUrl = item.optJSONObject("music")?.optString("playUrl", "") ?: ""
        if (musicUrl.startsWith("http")) {
            val f = File(context.cacheDir, "tiktok-sound-${System.currentTimeMillis()}.m4a")
            if (download(musicUrl, headers, f, MAX_AUDIO_BYTES) && f.length() >= 8000) {
                return Media(f, "tiktok-sound.m4a", "audio/mp4")
            }
            f.delete()
        }

        // Fallback: pull the audio track out of the video MP4.
        val video = item.optJSONObject("video")
        val videoUrls = listOf(
            video?.optString("playAddr", "") ?: "",
            video?.optString("downloadAddr", "") ?: ""
        ).filter { it.startsWith("http") }
        for (vu in videoUrls) {
            val f = File(context.cacheDir, "tiktok-video-${System.currentTimeMillis()}.mp4")
            val h = headers + mapOf("Range" to "bytes=0-${VIDEO_CLIP_BYTES - 1}")
            if (download(vu, h, f, VIDEO_CLIP_BYTES) && f.length() >= 20000) {
                return Media(f, "tiktok-video.mp4", "video/mp4")
            }
            f.delete()
        }
        return null
    }

    /* ----------------------------- Instagram ----------------------------- */

    private fun extractInstagramVideoUrls(html: String): List<String> {
        val urls = mutableListOf<String>()
        val key = "\"video_versions\":["
        var from = 0
        while (urls.size < 4) {
            val at = html.indexOf(key, from)
            if (at == -1) break
            val chunk = html.substring(at, minOf(html.length, at + 4000))
            for (m in Regex("\"url\":\"(https:[^\"]+)\"").findAll(chunk)) {
                val u = m.groupValues[1].replace("\\/", "/").replace("\\u0026", "&")
                if (u !in urls) urls.add(u)
            }
            from = at + key.length
        }
        return urls
    }

    private fun fetchInstagramMedia(context: Context, url: String): Media? {
        val path = try {
            java.net.URL(url).path ?: ""
        } catch (_: Exception) {
            return null
        }
        val match = Regex("/(reel|reels|p|tv)/([A-Za-z0-9_-]{5,})").find(path) ?: return null
        val kind = if (match.groupValues[1] == "p" || match.groupValues[1] == "tv") match.groupValues[1] else "reel"
        val shortcode = match.groupValues[2]

        // Public posts show their media links to search engine crawlers.
        val pageReq = Request.Builder()
            .url("https://www.instagram.com/$kind/$shortcode/")
            .header("User-Agent", GOOGLEBOT_UA)
            .header("Accept", "text/html,application/xhtml+xml")
            .header("Accept-Language", "en-US,en;q=0.9")
            .build()
        val html = try {
            client.newCall(pageReq).execute().use { res ->
                if (!res.isSuccessful) return null
                res.body?.string()
            }
        } catch (_: Exception) {
            null
        } ?: return null

        for (vu in extractInstagramVideoUrls(html).take(3)) {
            val f = File(context.cacheDir, "instagram-video-${System.currentTimeMillis()}.mp4")
            val h = mapOf(
                "User-Agent" to GOOGLEBOT_UA,
                "Referer" to "https://www.instagram.com/",
                "Range" to "bytes=0-${VIDEO_CLIP_BYTES - 1}"
            )
            if (download(vu, h, f, VIDEO_CLIP_BYTES) && f.length() >= 20000) {
                return Media(f, "instagram-video.mp4", "video/mp4")
            }
            f.delete()
        }
        return null
    }

    /* ---------------------------- Recognition ---------------------------- */

    suspend fun recognizeSocial(
        context: Context,
        url: String,
        token: String,
        tikTok: Boolean
    ): IdentifyResponse = withContext(Dispatchers.IO) {
        val media = try {
            if (tikTok) fetchTikTokMedia(context, url) else fetchInstagramMedia(context, url)
        } catch (_: Exception) {
            null
        } ?: return@withContext IdentifyResponse(ok = false, code = "link_unreadable", message = UNREADABLE)

        try {
            val duration = AudioClip.durationSeconds(media.file)
            val starts = candidateStarts(duration, 0.0)
            val res = recognizeMediaFile(media.file, token, starts)
            if (res != null) return@withContext res
            // Could not decode locally: send the downloaded bytes as they are (small files only).
            if (media.file.length() <= MAX_AUDIO_BYTES) {
                val bytes = media.file.readBytes()
                if (bytes.isNotEmpty()) {
                    val raw = AudD.recognizeByFile(token, bytes, media.filename, media.mime)
                    if (raw.ok) return@withContext raw
                }
            }
            IdentifyResponse(ok = false, code = "link_unreadable", message = UNREADABLE)
        } finally {
            try {
                media.file.delete()
            } catch (_: Exception) {
            }
        }
    }
}
