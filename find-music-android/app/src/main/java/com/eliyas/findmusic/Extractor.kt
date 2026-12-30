package com.eliyas.findmusic

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody
import org.json.JSONObject
import java.io.File

object Extractor {
    private const val PLAYER_URL = "https://www.youtube.com/youtubei/v1/player?prettyPrint=false"
    private const val CLIP_BYTES = 1200 * 1024

    private const val UA_VR =
        "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip"
    private const val UA_IOS = "com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)"

    private data class YtClient(val client: JSONObject, val userAgent: String)

    private val CLIENTS = listOf(
        YtClient(JSONObject().apply {
            put("clientName", "ANDROID_VR")
            put("clientVersion", "1.60.19")
            put("androidSdkVersion", 32)
            put("osName", "Android")
            put("osVersion", "12L")
            put("deviceMake", "Oculus")
            put("deviceModel", "Quest 3")
            put("hl", "en")
            put("gl", "US")
        }, UA_VR),
        YtClient(JSONObject().apply {
            put("clientName", "IOS")
            put("clientVersion", "20.10.4")
            put("deviceMake", "Apple")
            put("deviceModel", "iPhone16,2")
            put("osName", "iPhone")
            put("osVersion", "18.3.2.22D82")
            put("hl", "en")
            put("gl", "US")
        }, UA_IOS)
    )

    fun extractYouTubeId(url: String): String? {
        return try {
            val u = java.net.URL(url)
            val host = (u.host ?: "").lowercase().replace(Regex("^(www|m|music)\\."), "")
            when (host) {
                "youtu.be" -> {
                    val id = ((u.path ?: "") ?: "").trim('/').split('/').firstOrNull() ?: ""
                    if (id.length == 11 && id.all { it.isLetterOrDigit() || it == '-' || it == '_' }) id else null
                }
                "youtube.com", "youtube-nocookie.com" -> {
                    when {
                        (u.path ?: "") == "/watch" -> {
                            val id = u.query?.split('&')?.map { it.split('=') }
                                ?.firstOrNull { it.size == 2 && it[0] == "v" }?.get(1)
                            if (id != null && id.length == 11 && id.all { it.isLetterOrDigit() || it == '-' || it == '_' }) id else null
                        }
                        (u.path ?: "").startsWith("/shorts/") -> {
                            val id = (u.path ?: "").removePrefix("/shorts/").split('/').firstOrNull() ?: ""
                            if (id.length == 11 && id.all { it.isLetterOrDigit() || it == '-' || it == '_' }) id else null
                        }
                        (u.path ?: "").startsWith("/embed/") -> {
                            val id = (u.path ?: "").removePrefix("/embed/").split('/').firstOrNull() ?: ""
                            if (id.length == 11 && id.all { it.isLetterOrDigit() || it == '-' || it == '_' }) id else null
                        }
                        (u.path ?: "").startsWith("/v/") -> {
                            val id = (u.path ?: "").removePrefix("/v/").split('/').firstOrNull() ?: ""
                            if (id.length == 11 && id.all { it.isLetterOrDigit() || it == '-' || it == '_' }) id else null
                        }
                        (u.path ?: "").startsWith("/live/") -> {
                            val id = (u.path ?: "").removePrefix("/live/").split('/').firstOrNull() ?: ""
                            if (id.length == 11 && id.all { it.isLetterOrDigit() || it == '-' || it == '_' }) id else null
                        }
                        else -> null
                    }
                }
                else -> null
            }
        } catch (_: Exception) {
            null
        }
    }

    /** Lower score is better: m4a first, then opus/webm, then the rest. */
    private fun formatScore(itag: Int, mime: String): Double = when {
        mime.startsWith("audio/mp4") && itag == 140 -> 0.0
        mime.startsWith("audio/webm") && itag == 251 -> 1.0
        mime.startsWith("audio/webm") -> 1.5
        mime.startsWith("audio/mp4") -> 2.0
        mime.startsWith("audio/") -> 3.0
        mime.startsWith("video/mp4") -> 5.0
        else -> 20.0
    }

    private fun audioStreams(client: YtClient, videoId: String): List<String> {
        val body = JSONObject().apply {
            put("context", JSONObject().apply { put("client", client.client) })
            put("videoId", videoId)
            put("contentCheckOk", true)
            put("racyCheckOk", true)
        }
        val request = Request.Builder()
            .url(PLAYER_URL)
            .post(RequestBody.create("application/json; charset=utf-8".toMediaType(), body.toString()))
            .header("User-Agent", client.userAgent)
            .header("Origin", "https://www.youtube.com")
            .build()
        try {
            Links.client.newCall(request).execute().use { res ->
                if (!res.isSuccessful) return emptyList()
                val playerJson = res.body?.string() ?: return emptyList()
                val player = JSONObject(playerJson)
                val status = player.optJSONObject("playabilityStatus")?.optString("status", "") ?: ""
                if (status.isNotEmpty() && status != "OK") return emptyList()
                val streaming = player.optJSONObject("streamingData") ?: return emptyList()
                val found = mutableListOf<Pair<String, Double>>()
                for (key in listOf("adaptiveFormats", "formats")) {
                    val formats = streaming.optJSONArray(key) ?: continue
                    for (i in 0 until formats.length()) {
                        val fmt = formats.optJSONObject(i) ?: continue
                        val url = fmt.optString("url", "")
                        if (url.isEmpty()) continue
                        val mime = fmt.optString("mimeType", "")
                        val itag = fmt.optInt("itag", 0)
                        // adaptiveFormats: audio tracks only. formats: progressive audio (+video).
                        if (key == "adaptiveFormats" && !mime.startsWith("audio/")) continue
                        if (key == "formats" && !(mime.startsWith("audio/") || mime.startsWith("video/mp4"))) continue
                        found.add(url to formatScore(itag, mime))
                    }
                }
                return found.sortedBy { it.second }.map { it.first }
            }
        } catch (_: Exception) {
            return emptyList()
        }
    }

    private fun fetchYouTubeMedia(videoId: String, outFile: File): Boolean {
        for (client in CLIENTS) {
            for (url in audioStreams(client, videoId).take(3)) {
                val ok = Links.download(
                    url,
                    mapOf(
                        "Range" to "bytes=0-${CLIP_BYTES - 1}",
                        "User-Agent" to client.userAgent,
                        "Origin" to "https://www.youtube.com"
                    ),
                    outFile,
                    CLIP_BYTES
                )
                if (ok && outFile.length() >= 8000) return true
                outFile.delete()
            }
        }
        return false
    }

    suspend fun recognizeYouTubeUrl(context: Context, url: String, token: String): IdentifyResponse =
        withContext(Dispatchers.IO) {
            val videoId = extractYouTubeId(url)
                ?: return@withContext IdentifyResponse(ok = false, message = "لینک یوتیوب نامعتبر است.")
            val file = File(context.cacheDir, "yt-${System.currentTimeMillis()}.m4a")
            try {
                if (fetchYouTubeMedia(videoId, file)) {
                    val duration = AudioClip.durationSeconds(file).let { d ->
                        if (d <= 0.0 || d > 72.0) 72.0 else d
                    }
                    val starts = Links.candidateStarts(duration, 0.0)
                    val res = Links.recognizeMediaFile(file, token, starts)
                    if (res != null) return@withContext res
                    // Could not decode locally: send the downloaded clip as it is.
                    val bytes = file.readBytes()
                    val isMp4 = bytes.size > 8 && String(bytes, 4, 4, Charsets.US_ASCII) == "ftyp"
                    return@withContext AudD.recognizeByFile(
                        token,
                        bytes,
                        if (isMp4) "youtube-clip.m4a" else "youtube-clip.webm",
                        if (isMp4) "audio/mp4" else "audio/webm"
                    )
                }
            } catch (_: Exception) {
                // fall through to the fallbacks below
            } finally {
                try {
                    file.delete()
                } catch (_: Exception) {
                }
            }
            // With a paid AudD key the service can read the link itself.
            if (!AudD.isTestToken(token)) {
                val alt = AudD.recognizeByUrl(token, url)
                if (alt.ok) return@withContext alt
            }
            IdentifyResponse(ok = false, code = "link_unreadable", message = Links.UNREADABLE)
        }
}
