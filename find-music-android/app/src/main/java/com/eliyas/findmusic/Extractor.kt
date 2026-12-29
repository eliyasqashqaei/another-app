package com.eliyas.findmusic

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.schabi.newpipe.extractor.NewPipe
import org.schabi.newpipe.extractor.downloader.Downloader
import org.schabi.newpipe.extractor.downloader.Request as NPRequest
import org.schabi.newpipe.extractor.downloader.Response
import org.schabi.newpipe.extractor.stream.StreamInfo
import java.io.ByteArrayInputStream
import java.io.File

class DownloaderImpl : Downloader() {
    private val client = OkHttpClient()
    override fun execute(request: NPRequest): Response {
        val rb = Request.Builder().url(request.url())
        request.headers().forEach { (k, v) -> rb.addHeader(k, v) }
        val res = client.newCall(rb.build()).execute()
        val body = res.body
        val bytes = body?.bytes() ?: ByteArray(0)
        return Response(res.code, res.message, res.headers.toMultimap(), String(bytes), ByteArrayInputStream(bytes))
    }
}

object Extractor {
    @Volatile private var initialized = false

    fun init(context: Context) {
        if (initialized) return
        synchronized(this) {
            if (initialized) return
            NewPipe.init(DownloaderImpl())
            initialized = true
        }
    }

    suspend fun extractAudioUrl(context: Context, url: String): Result<String> =
        withContext(Dispatchers.IO) {
            try {
                init(context)
                val info = StreamInfo.getInfo(url)
                val stream = info.audioStreams.maxByOrNull { it.bitrate }
                    ?: info.audioStreams.firstOrNull()
                val u = stream?.content
                if (u.isNullOrBlank()) Result.failure(Exception("No audio stream found"))
                else Result.success(u)
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    suspend fun downloadToFile(context: Context, url: String, outFile: File): Result<File> =
        withContext(Dispatchers.IO) {
            try {
                val client = OkHttpClient()
                val req = Request.Builder().url(url)
                    .header("User-Agent", "Mozilla/5.0 (Linux; Android 10)")
                    .build()
                client.newCall(req).execute().use { resp ->
                    if (!resp.isSuccessful) {
                        return@withContext Result.failure(Exception("HTTP ${resp.code}"))
                    }
                    outFile.outputStream().use { out ->
                        resp.body?.byteStream()?.copyTo(out)
                    }
                }
                Result.success(outFile)
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
}
