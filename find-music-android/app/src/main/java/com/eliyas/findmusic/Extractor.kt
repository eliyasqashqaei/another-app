package com.eliyas.findmusic

import okhttp3.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

object Extractor {
    private val client = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .callTimeout(90, TimeUnit.SECONDS)
        .build()
    private const val YOUTUBE_PLAYER_URL = "https://www.youtube.com/youtubei/v1/player"
    private const val CLIENT_UA =
        "com.google.android.apps.youtube.vr.oculus/1.60.19 (Linux; U; Android 12L; eureka-user Build/SQ3A.220605.009.A1) gzip"
    private const val CLIP_BYTES = 600 * 1024

    data class AudioClip(
        val bytes: ByteArray,
        val filename: String,
        val contentType: String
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
                        else -> null
                    }
                }
                else -> null
            }
        } catch (_: Exception) {
            null
        }
    }

    suspend fun fetchAudioClip(videoId: String): AudioClip? = withContext(Dispatchers.IO) {
        val jsonBody = JSONObject().apply {
            put("context", JSONObject().apply {
                put("client", JSONObject().apply {
                    put("clientName", "ANDROID_VR")
                    put("clientVersion", "1.60.19")
                    put("androidSdkVersion", 32)
                    put("osName", "Android")
                    put("osVersion", "12L")
                    put("deviceMake", "Oculus")
                    put("deviceModel", "Quest 3")
                    put("hl", "en")
                    put("gl", "US")
                })
            })
            put("videoId", videoId)
            put("contentCheckOk", true)
            put("racyCheckOk", true)
        }

        val request = Request.Builder()
            .url(YOUTUBE_PLAYER_URL)
            .post(RequestBody.create("application/json; charset=utf-8".toMediaType(), jsonBody.toString()))
            .addHeader("User-Agent", CLIENT_UA)
            .addHeader("Origin", "https://www.youtube.com")
            .build()

        try {
            client.newCall(request).execute().use { res ->
                if (!res.isSuccessful) return@use null
                val playerJson = res.body?.string() ?: return@use null
                val player = JSONObject(playerJson)
                val status = player.optJSONObject("playabilityStatus")?.optString("status", "")
                if (status != null && status != "OK") return@use null

                val formats = player.optJSONObject("streamingData")?.optJSONArray("adaptiveFormats") ?: JSONArray()
                val audioFormats = mutableListOf<JSONObject>()
                for (i in 0 until formats.length()) {
                    val fmt = formats.optJSONObject(i) ?: continue
                    val mime = fmt.optString("mimeType", "")
                    if (mime.startsWith("audio/") && fmt.has("url")) {
                        audioFormats.add(fmt)
                    }
                }
                if (audioFormats.isEmpty()) return@use null

                val sorted = audioFormats.sortedBy { fmt ->
                    val mime = fmt.optString("mimeType", "")
                    val itag = fmt.optInt("itag", 0)
                    when {
                        mime.contains("mp4") && itag == 140 -> 0f
                        mime.contains("mp4") -> 2f
                        mime.contains("webm") || mime.contains("opus") -> 1f
                        else -> 10f
                    }
                }

                for (fmt in sorted.take(3)) {
                    val urlStr = fmt.optString("url", "")
                    if (urlStr.isEmpty()) continue
                    val clip: AudioClip? = try {
                        val rangeReq = Request.Builder()
                            .url(urlStr)
                            .header("Range", "bytes=0-${CLIP_BYTES - 1}")
                            .header("User-Agent", CLIENT_UA)
                            .header("Origin", "https://www.youtube.com")
                            .build()
                        client.newCall(rangeReq).execute().use { rangeRes ->
                            if (!rangeRes.isSuccessful) return@use null
                            val buffer = rangeRes.body?.bytes() ?: return@use null
                            if (buffer.size < 8000) return@use null
                            val isMp4 = fmt.optString("mimeType", "").contains("mp4")
                            AudioClip(
                                bytes = buffer,
                                filename = if (isMp4) "youtube-clip.m4a" else "youtube-clip.webm",
                                contentType = if (isMp4) "audio/mp4" else "audio/webm"
                            )
                        }
                    } catch (_: IOException) {
                        null
                    }
                    if (clip != null) return@use clip
                }
                null
            }
        } catch (_: Exception) {
            null
        }
    }

    suspend fun recognizeYouTubeUrl(url: String, token: String): IdentifyResponse {
        val videoId = extractYouTubeId(url) ?: return IdentifyResponse(ok = false, message = "لینک یوتیوب نامعتبر است.")
        val clip = fetchAudioClip(videoId) ?: return IdentifyResponse(ok = false, message = "نتوانستیم صوت این ویدیو را بگیریم. ویدیو را ذخیره کن و از تب «فایل» استفاده کن.")
        return AudD.recognizeByFile(token, clip.bytes, clip.filename, clip.contentType)
    }
}
