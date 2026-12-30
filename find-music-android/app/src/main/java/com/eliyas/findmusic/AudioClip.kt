package com.eliyas.findmusic

import android.content.Context
import android.media.AudioFormat
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.net.Uri
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

/**
 * Turns any audio or video file into a small 16 kHz mono WAV clip (12 seconds).
 * AudD only analyses the first ~12 seconds and rejects long/complex files,
 * so the app sends a clipped WAV just like the web version does.
 */
object AudioClip {
    const val CLIP_SECONDS = 12
    const val CLIP_RATE = 16000

    sealed class Result {
        class Ok(val wav: ByteArray) : Result()
        object TooLate : Result()
        object Failed : Result()
    }

    suspend fun toWavClip(
        context: Context,
        uri: Uri,
        startSec: Double,
        seconds: Int = CLIP_SECONDS
    ): Result = withContext(Dispatchers.IO) {
        try {
            decodeToWav({ extractor -> extractor.setDataSource(context, uri, null) }, startSec, seconds)
        } catch (_: Exception) {
            Result.Failed
        } catch (_: OutOfMemoryError) {
            Result.Failed
        }
    }

    suspend fun fileToWavClip(
        file: File,
        startSec: Double,
        seconds: Int = CLIP_SECONDS
    ): Result = withContext(Dispatchers.IO) {
        try {
            decodeToWav({ extractor -> extractor.setDataSource(file.absolutePath) }, startSec, seconds)
        } catch (_: Exception) {
            Result.Failed
        } catch (_: OutOfMemoryError) {
            Result.Failed
        }
    }

    fun durationSeconds(context: Context, uri: Uri): Double {
        val mmr = MediaMetadataRetriever()
        return try {
            mmr.setDataSource(context, uri)
            (mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L) / 1000.0
        } catch (_: Exception) {
            0.0
        } finally {
            try {
                mmr.release()
            } catch (_: Exception) {
            }
        }
    }

    fun durationSeconds(file: File): Double {
        val mmr = MediaMetadataRetriever()
        return try {
            mmr.setDataSource(file.absolutePath)
            (mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L) / 1000.0
        } catch (_: Exception) {
            0.0
        } finally {
            try {
                mmr.release()
            } catch (_: Exception) {
            }
        }
    }

    private fun decodeToWav(setup: (MediaExtractor) -> Unit, startSec: Double, seconds: Int): Result {
        val extractor = MediaExtractor()
        try {
            setup(extractor)

            var trackIndex = -1
            var format: MediaFormat? = null
            for (i in 0 until extractor.trackCount) {
                val f = extractor.getTrackFormat(i)
                val mime = f.getString(MediaFormat.KEY_MIME) ?: continue
                if (mime.startsWith("audio/")) {
                    trackIndex = i
                    format = f
                    break
                }
            }
            if (trackIndex < 0 || format == null) return Result.Failed

            val mime = format.getString(MediaFormat.KEY_MIME) ?: return Result.Failed
            extractor.selectTrack(trackIndex)

            var srcRate = if (format.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
                format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
            } else 44100
            var channels = if (format.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
                format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
            } else 2
            if (srcRate <= 0) srcRate = 44100
            if (channels <= 0) channels = 1

            val startUs = (startSec.coerceAtLeast(0.0) * 1_000_000.0).toLong()
            val endUs = startUs + seconds * 1_000_000L
            if (startUs > 0) {
                try {
                    extractor.seekTo(startUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
                } catch (_: Exception) {
                }
            }

            val codec = try {
                MediaCodec.createDecoderByType(mime)
            } catch (_: Exception) {
                return Result.Failed
            }
            try {
                codec.configure(format, null, null, 0)
                codec.start()

                val info = MediaCodec.BufferInfo()
                var inputDone = false
                var outputDone = false
                var pcmEncoding = AudioFormat.ENCODING_PCM_16BIT
                var sawAudio = false
                var pcm = ShortArray(srcRate * channels * 2)
                var count = 0
                var guard = 0

                try {
                    while (!outputDone && guard < 300_000) {
                        guard++
                        if (!inputDone) {
                            val inIdx = codec.dequeueInputBuffer(10_000)
                            if (inIdx >= 0) {
                                val inBuf = codec.getInputBuffer(inIdx)
                                if (inBuf == null) {
                                    inputDone = true
                                } else {
                                    val size = extractor.readSampleData(inBuf, 0)
                                    if (size < 0) {
                                        codec.queueInputBuffer(inIdx, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                                        inputDone = true
                                    } else {
                                        val pts = extractor.sampleTime
                                        codec.queueInputBuffer(inIdx, 0, size, pts, 0)
                                        extractor.advance()
                                    }
                                }
                            }
                        }

                        val outIdx = codec.dequeueOutputBuffer(info, 10_000)
                        if (outIdx == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                            val of = codec.outputFormat
                            pcmEncoding = if (of.containsKey(MediaFormat.KEY_PCM_ENCODING)) {
                                of.getInteger(MediaFormat.KEY_PCM_ENCODING)
                            } else AudioFormat.ENCODING_PCM_16BIT
                            if (of.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
                                val c = of.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                                if (c > 0) channels = c
                            }
                            if (of.containsKey(MediaFormat.KEY_SAMPLE_RATE)) {
                                val r = of.getInteger(MediaFormat.KEY_SAMPLE_RATE)
                                if (r > 0) srcRate = r
                            }
                        } else if (outIdx >= 0) {
                            if (info.size > 0) {
                                val outBuf = codec.getOutputBuffer(outIdx)
                                if (outBuf != null) {
                                    outBuf.position(info.offset)
                                    outBuf.limit(info.offset + info.size)
                                    val samples = bufferToShorts(outBuf, pcmEncoding)
                                    val frameCount = if (channels > 0) samples.size / channels else 0
                                    if (frameCount > 0) {
                                        sawAudio = true
                                        val ptsUs = info.presentationTimeUs
                                        val endOfBufferUs = ptsUs + frameCount.toLong() * 1_000_000L / srcRate
                                        val skipFrames = if (ptsUs < startUs) {
                                            ceil((startUs - ptsUs) / 1_000_000.0 * srcRate).toInt()
                                        } else 0
                                        val framesUntilEnd = floor((endUs - ptsUs) / 1_000_000.0 * srcRate).toInt()
                                        val fromFrame = min(max(skipFrames, 0), frameCount)
                                        val toFrame = min(max(framesUntilEnd, fromFrame), frameCount)
                                        val addFrames = toFrame - fromFrame
                                        if (addFrames > 0 && channels > 0) {
                                            val add = addFrames * channels
                                            if (count + add > pcm.size) {
                                                pcm = pcm.copyOf(max(pcm.size * 2, count + add))
                                            }
                                            System.arraycopy(samples, fromFrame * channels, pcm, count, add)
                                            count += add
                                        }
                                        if (endOfBufferUs >= endUs) outputDone = true
                                    }
                                }
                            }
                            codec.releaseOutputBuffer(outIdx, false)
                            if ((info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) outputDone = true
                        }
                    }
                } catch (_: Exception) {
                    // A cut-off download or a codec hiccup near the end: keep the audio decoded so far.
                }

                if (!sawAudio) return Result.Failed
                if (count <= 0) return Result.TooLate
                val frames = count / channels
                if (frames < srcRate / 2 && startUs > 0) return Result.TooLate
                return Result.Ok(buildWav(pcm, frames, channels, srcRate, seconds))
            } finally {
                try {
                    codec.stop()
                } catch (_: Exception) {
                }
                try {
                    codec.release()
                } catch (_: Exception) {
                }
            }
        } catch (_: Exception) {
            return Result.Failed
        } finally {
            try {
                extractor.release()
            } catch (_: Exception) {
            }
        }
    }

    private fun bufferToShorts(buf: ByteBuffer, encoding: Int): ShortArray {
        buf.order(ByteOrder.LITTLE_ENDIAN)
        when (encoding) {
            AudioFormat.ENCODING_PCM_FLOAT -> {
                val n = buf.remaining() / 4
                val out = ShortArray(n)
                for (i in 0 until n) {
                    val f = buf.float.coerceIn(-1f, 1f)
                    out[i] = (f * 32767f).toInt().toShort()
                }
                return out
            }
            AudioFormat.ENCODING_PCM_8BIT -> {
                val n = buf.remaining()
                val out = ShortArray(n)
                for (i in 0 until n) {
                    out[i] = (((buf.get().toInt() and 0xFF) - 128) shl 8).toShort()
                }
                return out
            }
            else -> {
                val n = buf.remaining() / 2
                val out = ShortArray(n)
                for (i in 0 until n) out[i] = buf.short
                return out
            }
        }
    }

    private fun buildWav(
        interleaved: ShortArray,
        frames: Int,
        channels: Int,
        srcRate: Int,
        seconds: Int
    ): ByteArray {
        val wanted = (frames.toDouble() * CLIP_RATE / srcRate).toInt()
        val outFrames = max(1, min(seconds * CLIP_RATE, wanted))
        val ratio = srcRate.toDouble() / CLIP_RATE
        val dataLen = outFrames * 2
        val buf = ByteBuffer.allocate(44 + dataLen).order(ByteOrder.LITTLE_ENDIAN)

        buf.put("RIFF".toByteArray(Charsets.US_ASCII))
        buf.putInt(36 + dataLen)
        buf.put("WAVE".toByteArray(Charsets.US_ASCII))
        buf.put("fmt ".toByteArray(Charsets.US_ASCII))
        buf.putInt(16)
        buf.putShort(1.toShort())
        buf.putShort(1.toShort())
        buf.putInt(CLIP_RATE)
        buf.putInt(CLIP_RATE * 2)
        buf.putShort(2.toShort())
        buf.putShort(16.toShort())
        buf.put("data".toByteArray(Charsets.US_ASCII))
        buf.putInt(dataLen)

        for (i in 0 until outFrames) {
            val from = floor(i * ratio).toInt()
            val next = floor((i + 1) * ratio).toInt()
            val to = min(frames, max(next, from + 1))
            var sum = 0.0
            var cnt = 0
            var j = from
            while (j < to) {
                var chSum = 0f
                var c = 0
                while (c < channels) {
                    val idx = j * channels + c
                    if (idx < interleaved.size) chSum += interleaved[idx].toFloat()
                    c++
                }
                sum += chSum / channels
                cnt++
                j++
            }
            val value = if (cnt > 0) (sum / cnt).toInt() else 0
            buf.putShort(value.coerceIn(-32768, 32767).toShort())
        }
        return buf.array()
    }
}
