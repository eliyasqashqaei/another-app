package com.eliyas.findmusic

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.FormBody
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toMediaTypeOrNull
import org.json.JSONObject
import java.io.File
import java.io.IOException

data class AudDResult(
    val title: String?,
    val artist: String?,
    val album: String?,
    val releaseDate: String?,
    val label: String?,
    val songLink: String?,
    val coverUrl: String?
)

object AudD {
    private const val ENDPOINT = "https://api.audd.io/"

    fun token(context: Context): String {
        val prefs = context.getSharedPreferences("findmusic", Context.MODE_PRIVATE)
        val t = prefs.getString("audd_token", "") ?: ""
        return t.ifBlank { "test" }
    }

    fun saveToken(context: Context, value: String) {
        context.getSharedPreferences("findmusic", Context.MODE_PRIVATE)
            .edit().putString("audd_token", value).apply()
    }

    suspend fun recognizeFile(context: Context, file: File): Result<AudDResult?> =
        withContext(Dispatchers.IO) {
            try {
                val client = OkHttpClient()
                val requestBody = MultipartBody.Builder().setType(MultipartBody.FORM)
                    .addFormDataPart("api_token", token(context))
                    .addFormDataPart("file", file.name, file.asRequestBody("audio/*".toMediaTypeOrNull()))
                    .addFormDataPart("return", "apple_music,spotify,deezer")
                    .build()
                val request = Request.Builder().url(ENDPOINT).post(requestBody).build()
                client.newCall(request).execute().use { response ->
                    val body = response.body?.string() ?: ""
                    parse(body)
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    suspend fun recognizeUrl(context: Context, url: String): Result<AudDResult?> =
        withContext(Dispatchers.IO) {
            try {
                val client = OkHttpClient()
                val form = FormBody.Builder()
                    .add("api_token", token(context))
                    .add("url", url)
                    .add("return", "apple_music,spotify,deezer")
                    .build()
                val request = Request.Builder().url(ENDPOINT).post(form).build()
                client.newCall(request).execute().use { response ->
                    val body = response.body?.string() ?: ""
                    parse(body)
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    private fun parse(body: String): Result<AudDResult?> {
        return try {
            val json = JSONObject(body)
            val status = json.optString("status")
            if (status != "success") {
                return Result.failure(IOException(json.optString("error", "AudD error")))
            }
            val result = json.optJSONObject("result") ?: return Result.success(null)
            val am = result.optJSONObject("apple_music")
            val cover = am?.optString("artwork")?.takeIf { it.isNotBlank() }
            Result.success(
                AudDResult(
                    title = result.optString("title").takeIf { it.isNotBlank() },
                    artist = result.optString("artist").takeIf { it.isNotBlank() },
                    album = result.optString("album").takeIf { it.isNotBlank() },
                    releaseDate = result.optString("release_date").takeIf { it.isNotBlank() },
                    label = result.optString("label").takeIf { it.isNotBlank() },
                    songLink = result.optString("song_link").takeIf { it.isNotBlank() },
                    coverUrl = cover
                )
            )
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}
