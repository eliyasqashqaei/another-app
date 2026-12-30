package com.eliyas.findmusic

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import coil.compose.AsyncImage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.File

private val Bg = Color(0xFF070B1A)
private val CardBg = Color(0x0EFFFFFF)
private val Border = Color(0x1CFFFFFF)
private val TextPrimary = Color(0xFFF2F4FF)
private val TextMuted = Color(0xFFA3ABC9)
private val Cyan = Color(0xFF2ED3B7)
private val GradStart = Color(0xFF7C5CFF)
private val GradMid = Color(0xFF4F8BFF)
private val GradEnd = Color(0xFF2ED3B7)

private val gradBrush = Brush.linearGradient(listOf(GradStart, GradMid, GradEnd))

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme(
                colorScheme = darkColorScheme(
                    primary = GradStart,
                    secondary = GradMid,
                    tertiary = GradEnd,
                    background = Bg,
                    surface = CardBg,
                    onPrimary = Color.White,
                    onBackground = TextPrimary,
                    onSurface = TextPrimary
                )
            ) {
                Surface(modifier = Modifier.fillMaxSize(), color = Bg) {
                    CompositionLocalProvider(LocalLayoutDirection provides androidx.compose.ui.unit.LayoutDirection.Rtl) {
                        App()
                    }
                }
            }
        }
    }
}

@Composable
fun App() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val prefs = remember { context.getSharedPreferences("findmusic", Context.MODE_PRIVATE) }
    val token = remember { AudD.resolveToken(prefs) }
    val isTest = AudD.isTestToken(token)

    var tab by remember { mutableStateOf(0) } // 0 mic, 1 file, 2 link
    var result by remember { mutableStateOf<Song?>(null) }
    var error by remember { mutableStateOf<String?>(null) }
    var info by remember { mutableStateOf<String?>(null) }

    fun begin() { result = null; error = null; info = null }

    fun settle(res: IdentifyResponse, source: String) {
        if (!res.ok) {
            result = null; info = null; error = res.message ?: "خطا"
        } else if (res.song != null) {
            result = res.song.copy(source = source); error = null; info = null
        } else {
            result = null; error = null; info = res.message ?: "آهنگی شناسایی نشد."
        }
    }

    Box(Modifier.fillMaxSize()) {
        // backdrop blobs
        Box(Modifier.fillMaxSize()) {
            Box(Modifier.size(420.dp).offset((-120).dp, (-180).dp).background(GradStart.copy(alpha = 0.5f), CircleShape))
            Box(Modifier.size(380.dp).offset(140.dp, 600.dp).background(Color(0xFF0F8F8A).copy(alpha = 0.4f), CircleShape))
            Box(Modifier.size(260.dp).offset(200.dp, 280.dp).background(Color(0xFFFF4F8B).copy(alpha = 0.14f), CircleShape))
        }

        Column(
            Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // hero
            Spacer(Modifier.height(24.dp))
            Box(
                Modifier.size(62.dp).clip(RoundedCornerShape(20.dp)).background(gradBrush),
                contentAlignment = Alignment.Center
            ) {
                Icon(Icons.Default.MusicNote, contentDescription = null, tint = Color.White, modifier = Modifier.size(28.dp))
            }
            Text("Find Music", fontSize = 32.sp, fontWeight = FontWeight.ExtraBold, color = TextPrimary, modifier = Modifier.padding(top = 10.dp))
            Text("آهنگ را پیدا کن؛ با میکروفون، فایل یا لینک ویدیو.", color = TextMuted, fontSize = 14.sp, modifier = Modifier.padding(top = 4.dp))
            if (isTest) {
                Surface(
                    color = Color(0x1FFFAA50), shape = RoundedCornerShape(999.dp),
                    modifier = Modifier.padding(top = 10.dp)
                ) {
                    Text("حالت آزمایشی • روزانه ۱۰ شناسایی", color = Color(0xFFFFD9A8), fontSize = 12.sp, modifier = Modifier.padding(horizontal = 12.dp, vertical = 3.dp))
                }
            }

            Spacer(Modifier.height(20.dp))

            // tabs
            Row(
                Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(Color(0xB30C1126)).padding(6.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                val tabs = listOf("میکروفون", "فایل", "لینک")
                val icons = listOf(Icons.Default.Mic, Icons.Default.Upload, Icons.Default.Link)
                tabs.forEachIndexed { i, label ->
                    val active = tab == i
                    Button(
                        onClick = { tab = i; error = null; info = null },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = if (active) Color.Transparent else Color.Transparent,
                            contentColor = if (active) Color.White else TextMuted
                        ),
                        contentPadding = PaddingValues(6.dp),
                        modifier = Modifier.weight(1f).clip(RoundedCornerShape(13.dp)).then(
                            if (active) Modifier.background(gradBrush) else Modifier
                        )
                    ) {
                        Icon(icons[i], contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text(label, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }

            Spacer(Modifier.height(16.dp))

            // card
            Surface(
                color = CardBg, shape = RoundedCornerShape(22.dp),
                border = androidx.compose.foundation.BorderStroke(1.dp, Border),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(Modifier.padding(18.dp)) {
                    when (tab) {
                        0 -> MicTab(context, token, { begin() }, { res -> settle(res, "mic") })
                        1 -> FileTab(context, token, { begin() }, { res -> settle(res, "file") })
                        2 -> LinkTab(context, token, isTest, { begin() }, { res -> settle(res, if (res.song?.source?.isNotEmpty() == true) res.song.source else "link") })
                    }
                }
            }

            // outcome
            Spacer(Modifier.height(16.dp))
            result?.let { ResultCard(it) }
            error?.let {
                Notice(it, isError = true)
            }
            info?.let {
                Notice(it, isError = false)
            }

            Spacer(Modifier.height(26.dp))
            Text(
                "صدا برای شناسایی به سرویس AudD فرستاده می‌شود. دانلود مستقیم آهنگ کامل ممکن نیست؛ پیش‌نمایش ۳۰ ثانیه‌ای و لینک سرویس‌های رسمی در دسترس است.",
                color = Color(0xFF727B9F), fontSize = 12.sp, textAlign = TextAlign.Center
            )
        }
    }
}

@Composable
fun Notice(text: String, isError: Boolean) {
    val bg = if (isError) Color(0x1FFF5C78) else Color(0x1F7C5CFF)
    val border = if (isError) Color(0x59FF5C78) else Color(0x527C5CFF)
    val iconColor = if (isError) Color(0xFFFFD4DA) else TextPrimary
    Surface(color = bg, shape = RoundedCornerShape(16.dp), border = androidx.compose.foundation.BorderStroke(1.dp, border)) {
        Row(Modifier.padding(14.dp, 16.dp), verticalAlignment = Alignment.Top) {
            Icon(if (isError) Icons.Default.Error else Icons.Default.MusicNote, contentDescription = null, tint = iconColor, modifier = Modifier.size(20.dp))
            Spacer(Modifier.width(10.dp))
            Text(text, color = if (isError) Color(0xFFFFD4DA) else TextPrimary, fontSize = 14.sp)
        }
    }
}

// ---------------- MIC ----------------
@Composable
fun MicTab(context: Context, token: String, onBegin: () -> Unit, onSettled: (IdentifyResponse) -> Unit) {
    var phase by remember { mutableStateOf("idle") } // idle/starting/recording/processing
    var seconds by remember { mutableFloatStateOf(0f) }
    val recorderRef = remember { mutableStateOf<MediaRecorder?>(null) }
    var file by remember { mutableStateOf<File?>(null) }
    val scope = rememberCoroutineScope()

    val permissionLauncher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) {
            startRecording(context, onBegin, { r -> recorderRef.value = r }, { f -> file = f }, { p -> phase = p })
        } else {
            phase = "idle"
            onSettled(IdentifyResponse(ok = false, message = "اجازه دسترسی به میکروفون داده نشد."))
        }
    }

    LaunchedEffect(phase) {
        if (phase == "recording") {
            val start = System.currentTimeMillis()
            while (phase == "recording") {
                kotlinx.coroutines.delay(100)
                val elapsed = (System.currentTimeMillis() - start) / 1000f
                if (elapsed >= 12f) {
                    seconds = 12f
                    stopRecording(recorderRef.value) { recorderRef.value = null }
                    phase = "processing"
                } else {
                    seconds = elapsed
                }
            }
        }
    }

    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp)) {
        // big mic button
        Box(
            Modifier.size(116.dp),
            contentAlignment = Alignment.Center
        ) {
            val isRecording = phase == "recording"
            val isBusy = phase == "starting" || phase == "processing"
            val buttonColor = if (isRecording) Brush.linearGradient(listOf(Color(0xFFFF5C93), Color(0xFFFF8A5C))) else gradBrush
            Button(
                onClick = {
                    if (isRecording) {
                        stopRecording(recorderRef.value) { recorderRef.value = null }
                        phase = "processing"
                    } else if (phase == "idle") {
                        phase = "starting"
                        onBegin()
                        val hasPerm = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
                        if (hasPerm) {
                            startRecording(context, onBegin, { r -> recorderRef.value = r }, { f -> file = f }, { p -> phase = p })
                        } else {
                            permissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                        }
                    }
                },
                enabled = !isBusy,
                colors = ButtonDefaults.buttonColors(containerColor = Color.Transparent),
                contentPadding = PaddingValues(0.dp),
                modifier = Modifier.size(116.dp).clip(CircleShape).background(buttonColor)
            ) {
                if (isBusy) {
                    CircularProgressIndicator(color = Color.White, modifier = Modifier.size(34.dp), strokeWidth = 3.dp)
                } else if (isRecording) {
                    Icon(Icons.Default.Stop, contentDescription = null, tint = Color.White, modifier = Modifier.size(34.dp))
                } else {
                    Icon(Icons.Default.Mic, contentDescription = null, tint = Color.White, modifier = Modifier.size(44.dp))
                }
            }
        }

        if (phase == "recording") {
            LinearProgressIndicator(
                progress = { (seconds / 12f).coerceIn(0f, 1f) },
                modifier = Modifier.fillMaxWidth(0.8f).height(6.dp).clip(RoundedCornerShape(999.dp)),
                color = Color(0xFFFF8A5C),
                trackColor = Color(0x1AFFFFFF)
            )
        }

        Text(
            when (phase) {
                "idle" -> "آماده‌ای؟ دکمه میکروفون را بزن"
                "starting" -> "در حال دسترسی به میکروفون…"
                "recording" -> "در حال گوش دادن… ${seconds.toInt()} از ۱۲ ثانیه"
                "processing" -> "در حال پیدا کردن آهنگ…"
                else -> ""
            },
            color = TextPrimary, fontWeight = FontWeight.Bold, fontSize = 16.sp, textAlign = TextAlign.Center
        )
        Text(
            when (phase) {
                "idle" -> "آهنگ را نزدیک گوشی پخش کن تا گوش بدهد و پیدایش کند."
                "starting" -> "اگر مرورگر اجازه خواست، «اجازه دادن» را انتخاب کن."
                "recording" -> "می‌توانی همین حالا ضبط را متوقف کنی تا شناسایی شروع شود."
                "processing" -> "چند لحظه صبر کن."
                else -> ""
            },
            color = TextMuted, fontSize = 13.sp, textAlign = TextAlign.Center
        )

        // process when phase becomes processing and file ready
        LaunchedEffect(phase, file) {
            if (phase == "processing" && file != null) {
                val f = file!!
                scope.launch {
                    try {
                        val bytes = f.readBytes()
                        val res = AudD.recognizeByFile(token, bytes, "microphone.m4a", "audio/mp4")
                        onSettled(res)
                    } catch (e: Exception) {
                        onSettled(IdentifyResponse(ok = false, message = "خطا در پردازش صدا."))
                    } finally {
                        phase = "idle"
                        file = null
                        seconds = 0f
                        try { f.delete() } catch (_: Exception) {}
                    }
                }
            }
        }

        Column(Modifier.fillMaxWidth().padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Tip("ضبط بعد از ۱۲ ثانیه خودش متوقف می‌شود.")
            Tip("هرچه صدای آهنگ واضح‌تر و بلندتر باشد، نتیجه دقیق‌تر است.")
            Tip("سرویس تشخیص روی صدای اصلی آهنگ بهترین نتیجه را می‌دهد.")
        }
    }
}

private fun startRecording(
    context: Context,
    onBegin: () -> Unit,
    setRecorder: (MediaRecorder?) -> Unit,
    setFile: (File?) -> Unit,
    setPhase: (String) -> Unit
) {
    try {
        val file = File(context.cacheDir, "mic-${System.currentTimeMillis()}.m4a")
        val recorder = MediaRecorder()
        recorder.setAudioSource(MediaRecorder.AudioSource.MIC)
        recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
        recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
        recorder.setOutputFile(file.absolutePath)
        recorder.prepare()
        recorder.start()
        setRecorder(recorder)
        setFile(file)
        setPhase("recording")
    } catch (e: Exception) {
        setPhase("idle")
    }
}

private fun stopRecording(recorder: MediaRecorder?, onReleased: () -> Unit) {
    try {
        recorder?.stop()
    } catch (_: Exception) {}
    try {
        recorder?.release()
    } catch (_: Exception) {}
    onReleased()
}

// ---------------- FILE ----------------
@Composable
fun FileTab(context: Context, token: String, onBegin: () -> Unit, onSettled: (IdentifyResponse) -> Unit) {
    var fileUri by remember { mutableStateOf<Uri?>(null) }
    var fileName by remember { mutableStateOf<String?>(null) }
    var fileSize by remember { mutableStateOf<Long>(0) }
    var startSec by remember { mutableStateOf("0") }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) {
            fileUri = uri
            fileName = getFileName(context, uri)
            fileSize = getFileSize(context, uri)
        }
    }

    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        // dropzone-like
        Surface(
            color = Color(0x08FFFFFF), shape = RoundedCornerShape(18.dp),
            border = androidx.compose.foundation.BorderStroke(1.5.dp, if (fileUri != null) Color(0x732ED3B7) else Color(0x38FFFFFF)),
            modifier = Modifier.fillMaxWidth().height(140.dp)
        ) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                    Icon(Icons.Default.MusicNote, contentDescription = null, tint = Color(0xFFCFD6FF), modifier = Modifier.size(30.dp))
                    Spacer(Modifier.height(6.dp))
                    Text(
                        if (fileUri != null) (fileName ?: "فایل انتخاب شد") else "فایل صوتی یا ویدیو را انتخاب کن",
                        color = TextPrimary, fontWeight = FontWeight.Bold, fontSize = 15.sp, textAlign = TextAlign.Center
                    )
                    Text(
                        if (fileUri != null) "${formatSize(fileSize)} • برای عوض کردن ضربه بزن" else "MP3، M4A، WAV، MP4، WEBM و…",
                        color = TextMuted, fontSize = 12.sp
                    )
                }
            }
        }

        Button(
            onClick = { picker.launch("*/*") },
            enabled = !busy,
            colors = ButtonDefaults.buttonColors(containerColor = Color(0x14FFFFFF), contentColor = TextPrimary),
            modifier = Modifier.fillMaxWidth()
        ) {
            Icon(Icons.Default.Upload, contentDescription = null)
            Spacer(Modifier.width(8.dp))
            Text("انتخاب فایل")
        }

        if (fileUri != null && !busy) {
            TextButton(onClick = { fileUri = null; fileName = null; fileSize = 0 }) {
                Icon(Icons.Default.Close, contentDescription = null, modifier = Modifier.size(15.dp))
                Spacer(Modifier.width(4.dp))
                Text("حذف فایل", color = TextMuted, fontSize = 13.sp)
            }
        }

        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            Text("شروع بررسی از ثانیه", color = Color(0xFFD9DEFA), fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            OutlinedTextField(
                value = startSec, onValueChange = { startSec = it },
                enabled = !busy,
                singleLine = true,
                modifier = Modifier.width(92.dp),
                textStyle = androidx.compose.ui.text.TextStyle(textAlign = TextAlign.Center, fontWeight = FontWeight.Bold)
            )
        }
        Text("۱۲ ثانیه از نقطه انتخابی بررسی می‌شود. اگر آهنگ پیدا نشد، چند نقطه دیگر هم امتحان می‌شود.", color = TextMuted, fontSize = 12.sp)

        Button(
            onClick = {
                val uri = fileUri ?: return@Button
                onBegin()
                busy = true
                val start = startSec.trim().toDoubleOrNull()?.coerceAtLeast(0.0) ?: 0.0
                scope.launch {
                    try {
                        if (fileSize > 300L * 1024 * 1024) {
                            onSettled(IdentifyResponse(ok = false, message = "فایل خیلی بزرگ است. یک فایل کوتاه‌تر (زیر ۳۰۰ مگابایت) انتخاب کن."))
                        } else {
                            val res = withContext(Dispatchers.IO) {
                                Links.recognizeLocalFile(context, uri, token, start)
                                    ?: recognizeRawFile(context, uri, token, fileName)
                            }
                            onSettled(res)
                        }
                    } catch (e: Exception) {
                        onSettled(
                            IdentifyResponse(
                                ok = false,
                                message = "خطایی در پردازش فایل رخ داد: " + (e.message ?: e.javaClass.simpleName)
                            )
                        )
                    } finally {
                        busy = false
                    }
                }
            },
            enabled = fileUri != null && !busy,
            colors = ButtonDefaults.buttonColors(containerColor = Color.Transparent, contentColor = Color.White),
            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(if (fileUri != null && !busy) gradBrush else Brush.linearGradient(listOf(Color(0x4D7C5CFF), Color(0x4D7C5CFF))))
        ) {
            if (busy) {
                CircularProgressIndicator(color = Color.White, modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                Spacer(Modifier.width(8.dp))
                Text("در حال گوش دادن به فایل…")
            } else {
                Text("پیدا کردن آهنگ", fontWeight = FontWeight.Bold)
            }
        }
    }
}

// ---------------- LINK ----------------
@Composable
fun LinkTab(context: Context, token: String, isTest: Boolean, onBegin: () -> Unit, onSettled: (IdentifyResponse) -> Unit) {
    var url by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    val detected = detectPlatform(url.trim())

    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        OutlinedTextField(
            value = url, onValueChange = { url = it },
            enabled = !busy,
            singleLine = true,
            placeholder = { Text("https://www.youtube.com/watch?v=...", color = TextMuted.copy(alpha = 0.55f)) },
            leadingIcon = { Icon(Icons.Default.Link, contentDescription = null, tint = TextMuted) },
            modifier = Modifier.fillMaxWidth(),
            textStyle = androidx.compose.ui.text.TextStyle(textAlign = androidx.compose.ui.text.style.TextAlign.Left)
        )

        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("YouTube", "Instagram", "TikTok", "SoundCloud").forEach { p ->
                val active = detected == p
                Surface(
                    color = if (active) Color(0x407C5CFF) else Color(0x08FFFFFF),
                    shape = RoundedCornerShape(999.dp),
                    border = androidx.compose.foundation.BorderStroke(1.dp, if (active) Color(0xA67C5CFF) else Border)
                ) {
                    Text(p, color = if (active) Color.White else TextMuted, fontSize = 12.sp, modifier = Modifier.padding(horizontal = 13.dp, vertical = 4.dp))
                }
            }
        }

        Button(
            onClick = {
                val value = url.trim()
                if (value.isEmpty() || busy) return@Button
                onBegin()
                busy = true
                scope.launch {
                    try {
                        val res = identifyLink(context, value, token)
                        onSettled(res)
                    } catch (e: Exception) {
                        onSettled(IdentifyResponse(ok = false, message = "خطا در بررسی لینک."))
                    } finally {
                        busy = false
                    }
                }
            },
            enabled = url.trim().isNotEmpty() && !busy,
            colors = ButtonDefaults.buttonColors(containerColor = Color.Transparent, contentColor = Color.White),
            modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(
                if (url.trim().isNotEmpty() && !busy) gradBrush else Brush.linearGradient(listOf(Color(0x737C5CFF), Color(0x737C5CFF)))
            )
        ) {
            if (busy) {
                CircularProgressIndicator(color = Color.White, modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                Spacer(Modifier.width(8.dp))
                Text("در حال بررسی ویدیو…")
            } else {
                Text("پیدا کردن آهنگ داخل ویدیو", fontWeight = FontWeight.Bold)
            }
        }

        Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Tip("لینک ویدیو را از YouTube، Instagram، TikTok یا SoundCloud بچسبان.")
            Tip("در یوتیوب، ۱۲ ثانیه از چند نقطه ویدیو بررسی می‌شود.")
            Tip("اگر لینک خصوصی باشد، ویدیو را ذخیره کن و در تب «فایل» بگذار.")
            if (isTest) Tip("در حالت آزمایشی، لینک SoundCloud به کلید رایگان AudD نیاز دارد.")
        }
    }
}

private suspend fun identifyLink(context: Context, rawUrl: String, token: String): IdentifyResponse {
    val url = if (rawUrl.startsWith("http://", true) || rawUrl.startsWith("https://", true)) rawUrl else "https://$rawUrl"
    val ytId = Extractor.extractYouTubeId(url)
    if (ytId != null) {
        val res = Extractor.recognizeYouTubeUrl(context, url, token)
        return res.copy(song = res.song?.copy(source = "youtube"))
    }
    val host = try { (java.net.URL(url).host ?: "").lowercase() } catch (_: Exception) { "" }
    val bare = host.replace(Regex("^(www|m)\\."), "")
    val isTikTok = bare == "tiktok.com" || bare.endsWith(".tiktok.com")
    val isInstagram = bare == "instagram.com" || bare.endsWith(".instagram.com") ||
        bare == "instagr.am" || bare.endsWith(".instagr.am")
    if (isTikTok || isInstagram) {
        val res = Links.recognizeSocial(context, url, token, isTikTok)
        return res.copy(song = res.song?.copy(source = if (isTikTok) "tiktok" else "instagram"))
    }
    val res = AudD.recognizeByUrl(token, url)
    val source = if (bare.endsWith("soundcloud.com")) "soundcloud" else "link"
    return res.copy(song = res.song?.copy(source = source))
}

// ---------------- RESULT CARD ----------------
@Composable
fun ResultCard(song: Song) {
    val context = LocalContext.current
    var playing by remember { mutableStateOf(false) }
    var playError by remember { mutableStateOf(false) }
    var artFailed by remember { mutableStateOf(false) }
    val mediaPlayer = remember { mutableStateOf<MediaPlayer?>(null) }

    DisposableEffect(song) {
        onDispose {
            mediaPlayer.value?.release()
            mediaPlayer.value = null
        }
    }

    val title = song.title ?: "عنوان نامشخص"
    val artist = song.artist ?: "هنرمند نامشخص"
    val badge = when (song.source) {
        "mic" -> "شناسایی با میکروفون"
        "file" -> "شناسایی از فایل"
        "youtube" -> "شناسایی از لینک یوتیوب"
        "tiktok" -> "شناسایی از لینک تیک‌تاک"
        "instagram" -> "شناسایی از لینک اینستاگرام"
        else -> "شناسایی شد"
    }

    Surface(color = Color(0x297C5CFF), shape = RoundedCornerShape(22.dp), border = androidx.compose.foundation.BorderStroke(1.dp, Color(0x24FFFFFF))) {
        Column(Modifier.padding(18.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                // cover
                Box(Modifier.size(118.dp).clip(RoundedCornerShape(18.dp)).background(Color(0x12FFFFFF))) {
                    if (song.artwork != null && !artFailed) {
                        AsyncImage(
                            model = song.artwork,
                            contentDescription = "کاور $title",
                            onError = { artFailed = true },
                            modifier = Modifier.fillMaxSize()
                        )
                    } else {
                        Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                            Icon(Icons.Default.MusicNote, contentDescription = null, tint = Color(0xFFCFD6FF), modifier = Modifier.size(44.dp))
                        }
                    }
                }

                Column(Modifier.weight(1f)) {
                    Surface(color = Color(0x387C5CFF), shape = RoundedCornerShape(999.dp)) {
                        Text(badge, color = Color(0xFFD7DCFF), fontSize = 12.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(horizontal = 10.dp, vertical = 2.dp))
                    }
                    Text(title, color = TextPrimary, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold, modifier = Modifier.padding(top = 6.dp))
                    Text(artist, color = Color(0xFFC8CFF0), fontSize = 16.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 2.dp))

                    // meta
                    Column(Modifier.padding(top = 8.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        song.album?.let { MetaRow("آلبوم", it) }
                        song.releaseDate?.let { MetaRow("انتشار", it) }
                        song.label?.let { MetaRow("ناشر", it) }
                    }
                }
            }

            // preview
            if (song.previewUrl != null) {
                Spacer(Modifier.height(12.dp))
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    IconButton(
                        onClick = {
                            val mp = mediaPlayer.value
                            if (playing) {
                                mp?.pause(); playing = false
                            } else {
                                try {
                                    if (mp == null) {
                                        val newMp = MediaPlayer().apply {
                                            setDataSource(song.previewUrl)
                                            prepareAsync()
                                            setOnPreparedListener { start(); playing = true }
                                            setOnCompletionListener { playing = false }
                                            setOnErrorListener { _, _, _ -> playError = true; true }
                                        }
                                        mediaPlayer.value = newMp
                                    } else {
                                        mp.start(); playing = true
                                    }
                                    playError = false
                                } catch (e: Exception) {
                                    playError = true
                                }
                            }
                        },
                        modifier = Modifier.size(42.dp).clip(CircleShape).background(Color.White)
                    ) {
                        Icon(if (playing) Icons.Default.Pause else Icons.Default.PlayArrow, contentDescription = null, tint = Color(0xFF0A0F24))
                    }
                    Column {
                        Text("پیش‌نمایش ۳۰ ثانیه‌ای", color = TextPrimary, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        Text(if (playError) "پخش در مرورگر ممکن نشد" else if (playing) "در حال پخش…" else "برای شنیدن کلیک کن", color = TextMuted, fontSize = 12.sp)
                    }
                }
            }

            // actions
            Spacer(Modifier.height(12.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                song.previewUrl?.let { url ->
                    ActionButton("دانلود پیش‌نمایش", GradStart) {
                        // open in browser
                        val intent = android.content.Intent(android.content.Intent.ACTION_VIEW, Uri.parse(url))
                        context.startActivity(intent)
                    }
                }
                song.links.spotify?.let { ActionButton("Spotify", Color(0xFF1DB954)) { openUrl(context, it) } }
                song.links.appleMusic?.let { ActionButton("Apple Music", Color(0xFFFA2D48)) { openUrl(context, it) } }
                song.links.deezer?.let { ActionButton("Deezer", Color(0xFFA238FF)) { openUrl(context, it) } }
            }
            Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                val q = listOf(song.artist, song.title).filterNotNull().joinToString(" ")
                if (q.isNotBlank()) {
                    ActionButton("جستجو در یوتیوب", Color(0xFFFF0033)) {
                        openUrl(context, "https://www.youtube.com/results?search_query=${Uri.encode(q)}")
                    }
                }
                song.songLink?.let { ActionButton("صفحه آهنگ", Color(0xFF555555)) { openUrl(context, it) } }
            }

            song.timecode?.let {
                Text("لحظه تشخیص در آهنگ اصلی: $it", color = Color(0xFF7F88AD), fontSize = 12.sp, modifier = Modifier.padding(top = 10.dp))
            }
        }
    }
}

@Composable
fun MetaRow(label: String, value: String) {
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Text("$label:", color = Color(0xFF7F88AD), fontSize = 12.sp)
        Text(value, color = TextMuted, fontSize = 12.sp)
    }
}

@Composable
fun ActionButton(label: String, color: Color, onClick: () -> Unit) {
    Button(
        onClick = onClick,
        colors = ButtonDefaults.buttonColors(containerColor = color.copy(alpha = 0.85f), contentColor = Color.White),
        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 7.dp),
        shape = RoundedCornerShape(12.dp)
    ) {
        Text(label, fontSize = 13.sp, fontWeight = FontWeight.Bold)
    }
}

private fun openUrl(context: Context, url: String) {
    try {
        context.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW, Uri.parse(url)))
    } catch (_: Exception) {}
}

@Composable
fun Tip(text: String) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top) {
        Box(Modifier.size(6.dp).offset(y = 6.dp).background(Cyan, CircleShape))
        Spacer(Modifier.width(8.dp))
        Text(text, color = TextMuted, fontSize = 12.sp)
    }
}

private fun detectPlatform(rawUrl: String): String? {
    return try {
        val host = (java.net.URL(rawUrl).host ?: "").lowercase().replace(Regex("^(www|m|music)\\."), "")
        when {
            host == "youtu.be" || host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com") -> "YouTube"
            host.endsWith("instagram.com") || host == "instagr.am" -> "Instagram"
            host.endsWith("tiktok.com") -> "TikTok"
            host.endsWith("soundcloud.com") -> "SoundCloud"
            else -> null
        }
    } catch (_: Exception) { null }
}

// Fallback for files the decoder cannot read: send the original bytes if they are small enough.
private suspend fun recognizeRawFile(context: Context, uri: Uri, token: String, fileName: String?): IdentifyResponse {
    val resolver = context.contentResolver
    val maxBytes = 10 * 1024 * 1024
    val bytes = try {
        resolver.openInputStream(uri)?.use { input ->
            val out = ByteArrayOutputStream()
            val buf = ByteArray(64 * 1024)
            var total = 0
            while (true) {
                val n = input.read(buf)
                if (n < 0) break
                total += n
                if (total > maxBytes) {
                    return IdentifyResponse(
                        ok = false,
                        message = "برنامه نتوانست صدای این فایل را بخواند و حجم فایل هم بیشتر از ۱۰ مگابایت است. یک فایل MP3، M4A یا WAV کوتاه‌تر امتحان کن."
                    )
                }
                out.write(buf, 0, n)
            }
            out.toByteArray()
        }
    } catch (_: Exception) {
        null
    } ?: return IdentifyResponse(ok = false, message = "فایل خوانده نشد. دوباره انتخابش کن.")
    if (bytes.isEmpty()) return IdentifyResponse(ok = false, message = "فایل خالی است.")
    val detected = resolver.getType(uri)?.takeIf { it.isNotBlank() && it != "*/*" }
    val mime = detected ?: guessMimeType(fileName)
    return AudD.recognizeByFile(token, bytes, fileName?.takeIf { it.isNotBlank() } ?: "clip", mime)
}

private fun guessMimeType(fileName: String?): String {
    return when (fileName?.substringAfterLast('.', "")?.lowercase()) {
        "mp3" -> "audio/mpeg"
        "m4a", "mp4", "aac" -> "audio/mp4"
        "wav" -> "audio/wav"
        "ogg", "oga" -> "audio/ogg"
        "opus" -> "audio/opus"
        "webm" -> "audio/webm"
        "flac" -> "audio/flac"
        "3gp" -> "audio/3gpp"
        else -> "application/octet-stream"
    }
}

private fun getFileName(context: Context, uri: Uri): String? {
    var name: String? = null
    context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
        val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
        if (cursor.moveToFirst() && idx >= 0) name = cursor.getString(idx)
    }
    return name
}

private fun getFileSize(context: Context, uri: Uri): Long {
    var size = 0L
    context.contentResolver.query(uri, null, null, null, null)?.use { cursor ->
        val idx = cursor.getColumnIndex(OpenableColumns.SIZE)
        if (cursor.moveToFirst() && idx >= 0) size = cursor.getLong(idx)
    }
    return size
}

private fun formatSize(bytes: Long): String {
    return if (bytes >= 1024 * 1024) String.format("%.1f مگابایت", bytes / (1024.0 * 1024.0)) else "${Math.max(1, (bytes / 1024).toInt())} کیلوبایت"
}
