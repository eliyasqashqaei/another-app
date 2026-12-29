package com.eliyas.findmusic

import android.content.SharedPreferences
import okhttp3.*
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MediaType.Companion.toMediaTypeOrNull
import okhttp3.RequestBody.Companion.toRequestBody
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

data class SongLinks(
    val spotify: String? = null,
    val appleMusic: String? = null,
    val deezer: String? = null
)

data class Song(
    val artist: String? = null,
    val title: String? = null,
    val album: String? = null,
    val releaseDate: String? = null,
    val label: String? = null,
    val timecode: String? = null,
    val songLink: String? = null,
    val artwork: String? = null,
    val previewUrl: String? = null,
    val links: SongLinks = SongLinks(),
    val source: String = ""
)

data class IdentifyResponse(
    val ok: Boolean = false,
    val song: Song? = null,
    val message: String? = null,
    val code: String? = null
)

object AudD {
    private val client = OkHttpClient.Builder()
        .connectTimeout(20, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .callTimeout(90, TimeUnit.SECONDS)
        .build()
    const val ENDPOINT = "https://api.audd.io/"

    fun resolveToken(prefs: SharedPreferences): String {
        val token = prefs.getString("audd_token", "test")?.trim() ?: "test"
        return if (token.isEmpty()) "test" else token
    }

    fun isTestToken(token: String): Boolean = token == "test"

    suspend fun recognizeByFile(token: String, bytes: ByteArray, filename: String, contentType: String): IdentifyResponse {
        val mediaType = contentType.toMediaTypeOrNull() ?: "application/octet-stream".toMediaType()
        val body = MultipartBody.Builder()
            .setType(MultipartBody.FORM)
            .addFormDataPart("api_token", token)
            .addFormDataPart("return", "apple_music,spotify,deezer")
            .addFormDataPart("market", "us")
            .addFormDataPart("file", filename,
                bytes.toRequestBody(mediaType))
            .build()

        val request = Request.Builder().url(ENDPOINT).post(body).build()
        return withContext(Dispatchers.IO) {
            try {
                client.newCall(request).execute().use { res ->
                    if (!res.isSuccessful) {
                        if (res.code == 413) {
                            return@use IdentifyResponse(ok = false, code = "file_too_large", message = "حجم فایل بیشتر از حد مجاز است. یک تکه ۱۲ ثانیه‌ای بفرست.")
                        }
                        return@use IdentifyResponse(ok = false, message = "HTTP ${res.code}")
                    }
                    val json = res.body?.string() ?: return@use IdentifyResponse(ok = false, message = "Empty response")
                    parseAuddResponse(json)
                }
            } catch (e: IOException) {
                IdentifyResponse(ok = false, message = "اتصال به سرور برقرار نشد. اینترنت را بررسی کن.")
            } catch (e: Exception) {
                IdentifyResponse(ok = false, message = "خطا در ارتباط با سرور تشخیص: " + (e.message ?: e.javaClass.simpleName))
            }
        }
    }

    suspend fun recognizeByUrl(token: String, url: String): IdentifyResponse {
        val form = FormBody.Builder()
            .add("api_token", token)
            .add("return", "apple_music,spotify,deezer")
            .add("market", "us")
            .add("url", url)
            .build()
        val request = Request.Builder().url(ENDPOINT).post(form).build()
        return withContext(Dispatchers.IO) {
            try {
                client.newCall(request).execute().use { res ->
                    if (!res.isSuccessful) return@use IdentifyResponse(ok = false, message = "HTTP ${res.code}")
                    val json = res.body?.string() ?: return@use IdentifyResponse(ok = false, message = "Empty response")
                    parseAuddResponse(json)
                }
            } catch (e: IOException) {
                IdentifyResponse(ok = false, message = "اتصال به سرور برقرار نشد. اینترنت را بررسی کن.")
            }
        }
    }

    private fun parseAuddResponse(json: String): IdentifyResponse {
        return try {
            val r = JSONObject(json)
            val status = r.optString("status", "")
            if (status == "success") {
                val result = r.optJSONObject("result")
                if (result != null) {
                    return IdentifyResponse(ok = true, song = normalizeSong(result))
                }
                return IdentifyResponse(ok = true, message = "صدا بررسی شد، اما آهنگی شناسایی نشد.")
            }
            val errorCode = r.optJSONObject("error")?.optInt("error_code", 0) ?: 0
            val errorMsg = r.optJSONObject("error")?.optString("error_message", "") ?: ""
            interpretError(errorCode, errorMsg)
        } catch (e: Exception) {
            IdentifyResponse(ok = false, message = "پاسخ سرور خوانده نشد.")
        }
    }

    private fun interpretError(code: Int, msg: String): IdentifyResponse {
        return when (code) {
            900, 903 -> IdentifyResponse(ok = false, code = "invalid_token", message = "کلید سرویس تشخیص آهنگ نامعتبر است.")
            901, 902 -> IdentifyResponse(ok = false, code = "quota", message = "سهمیه درخواست‌ها تمام شده است.")
            19 -> IdentifyResponse(ok = false, code = "failed", message = "سرویس تشخیص نتوانست این مورد را پردازش کند. یک تکه ۲ تا ۱۲ ثانیه‌ای از آهنگ اصلی امتحان کن.")
            600, 601, 602 -> IdentifyResponse(ok = false, code = "link_unreadable", message = "نتوانستیم صدای این لینک را بخوانیم. ویدیو را ذخیره کن و از تب «فایل» استفاده کن.")
            700, 701, 702 -> IdentifyResponse(ok = false, code = "no_file", message = "فایلی برای شناسایی دریافت نشد.")
            400 -> IdentifyResponse(ok = false, code = "file_too_large", message = "حجم فایل بیشتر از حد مجاز است.")
            500 -> IdentifyResponse(ok = false, code = "invalid_audio", message = "فایل صوتی معتبر نبود. یک فایل MP3، M4A یا WAV امتحان کن.")
            300 -> IdentifyResponse(ok = false, code = "failed", message = "صدا برای تشخیص مناسب نبود. یک تکه ۲ تا ۱۲ ثانیه‌ای از آهنگ اصلی امتحان کن.")
            else -> IdentifyResponse(ok = false, code = "failed", message = msg.ifEmpty { "سرویس تشخیص آهنگ را شناسایی نکرد." })
        }
    }

    private fun normalizeSong(r: JSONObject): Song {
        val am = r.optJSONObject("apple_music") ?: JSONObject()
        val sp = r.optJSONObject("spotify") ?: JSONObject()
        val dz = r.optJSONObject("deezer") ?: JSONObject()

        val artworkTemplate = textOrNull(am.optJSONObject("artwork")?.optString("url"))
        val artwork = artworkTemplate?.replace("{w}x{h}", "600x600")
            ?: textOrNull(sp.optJSONObject("album")?.optJSONArray("images")?.optJSONObject(0)?.optString("url"))
            ?: textOrNull(dz.optJSONObject("album")?.optString("cover_xl"))

        val previewUrl = textOrNull(am.optJSONArray("previews")?.optJSONObject(0)?.optString("url"))
            ?: textOrNull(sp.optString("preview_url"))
            ?: textOrNull(dz.optString("preview"))

        val spLinks = sp.optJSONObject("external_urls")
        return Song(
            artist = textOrNull(r.optString("artist")),
            title = textOrNull(r.optString("title")),
            album = textOrNull(r.optString("album")),
            releaseDate = textOrNull(r.optString("release_date")),
            label = textOrNull(r.optString("label")),
            timecode = textOrNull(r.optString("timecode")),
            songLink = textOrNull(r.optString("song_link")),
            artwork = artwork,
            previewUrl = previewUrl,
            links = SongLinks(
                spotify = textOrNull(spLinks?.optString("spotify")),
                appleMusic = textOrNull(am.optString("url")),
                deezer = textOrNull(dz.optString("link"))
            ),
            source = ""
        )
    }

    private fun textOrNull(value: String?): String? {
        if (value == null) return null
        val t = value.trim()
        return if (t.isEmpty()) null else t
    }
}
