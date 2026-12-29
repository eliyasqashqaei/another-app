package com.eliyas.findmusic

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.MediaRecorder
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import coil.compose.AsyncImage
import kotlinx.coroutines.launch
import java.io.File

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            MaterialTheme {
                Surface(modifier = Modifier.fillMaxSize()) {
                    FindMusicScreen()
                }
            }
        }
    }
}

@Composable
fun FindMusicScreen() {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var tab by remember { mutableStateOf(0) }
    var isRecording by remember { mutableStateOf(false) }
    var isBusy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("") }
    var result by remember { mutableStateOf<AudDResult?>(null) }
    var link by remember { mutableStateOf("") }
    var token by remember { mutableStateOf(AudD.token(context)) }
    var recorder by remember { mutableStateOf<MediaRecorder?>(null) }
    var recordingFile by remember { mutableStateOf<File?>(null) }

    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) {
            startRecording(context, { r -> recorder = r }, { f -> recordingFile = f }, { isRecording = true }, { status = "در حال ضبط..." })
        } else {
            status = "مجوز میکروفون داده نشد"
        }
    }

    val filePicker = rememberLauncherForActivityResult(
        ActivityResultContracts.GetContent()
    ) { uri: Uri? ->
        uri?.let {
            scope.launch {
                identifyUri(context, it, { isBusy = true }, { isBusy = false }, { s -> status = s }, { r -> result = r })
            }
        }
    }

    fun stopRecordingAndIdentify() {
        recorder?.apply {
            try { stop() } catch (_: Exception) { }
            release()
        }
        recorder = null
        isRecording = false
        recordingFile?.let { f ->
            scope.launch {
                identifyFile(context, f, { isBusy = true }, { isBusy = false }, { s -> status = s }, { r -> result = r })
            }
        }
    }

    Column(
        modifier = Modifier.fillMaxSize().padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("شناسایی آهنگ", style = MaterialTheme.typography.headlineMedium)

        OutlinedTextField(
            value = token,
            onValueChange = {
                token = it
                AudD.saveToken(context, it)
            },
            label = { Text("توکن AudD (اختیاری)") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(selected = tab == 0, onClick = { tab = 0 }, label = { Text("میکروفون") })
            FilterChip(selected = tab == 1, onClick = { tab = 1 }, label = { Text("فایل") })
            FilterChip(selected = tab == 2, onClick = { tab = 2 }, label = { Text("لینک") })
        }

        when (tab) {
            0 -> {
                Button(onClick = {
                    if (isRecording) {
                        stopRecordingAndIdentify()
                    } else {
                        val granted = ContextCompat.checkSelfPermission(
                            context, Manifest.permission.RECORD_AUDIO
                        ) == PackageManager.PERMISSION_GRANTED
                        if (granted) {
                            startRecording(context, { r -> recorder = r }, { f -> recordingFile = f }, { isRecording = true }, { status = "در حال ضبط..." })
                        } else {
                            permissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                        }
                    }
                }) {
                    Text(if (isRecording) "توقف و شناسایی" else "شروع ضبط")
                }
            }
            1 -> {
                Button(onClick = { filePicker.launch("audio/*") }, enabled = !isBusy) {
                    Text("انتخاب فایل صوتی")
                }
            }
            2 -> {
                OutlinedTextField(
                    value = link,
                    onValueChange = { link = it },
                    label = { Text("لینک یوتیوب / اینستاگرام / تیک‌تاک") },
                    modifier = Modifier.fillMaxWidth(),
                    singleLine = true
                )
                Button(onClick = {
                    scope.launch {
                        identifyLink(context, link, { isBusy = true }, { isBusy = false }, { s -> status = s }, { r -> result = r })
                    }
                }, enabled = !isBusy && link.isNotBlank()) {
                    Text("شناسایی از لینک")
                }
            }
        }

        if (isBusy) {
            Box(modifier = Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator()
            }
        }

        if (status.isNotBlank()) {
            Text(status)
        }

        result?.let { r -> ResultCard(r) }
    }
}

@Composable
fun ResultCard(r: AudDResult) {
    Card(modifier = Modifier.fillMaxWidth()) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            r.coverUrl?.let { url ->
                AsyncImage(
                    model = url,
                    contentDescription = null,
                    modifier = Modifier.size(120.dp)
                )
            }
            r.title?.let { Text("عنوان: $it", style = MaterialTheme.typography.titleMedium) }
            r.artist?.let { Text("خواننده: $it") }
            r.album?.let { Text("آلبوم: $it") }
            r.releaseDate?.let { Text("تاریخ انتشار: $it") }
            r.label?.let { Text("لیبل: $it") }
            r.songLink?.let { Text("لینک: $it") }
        }
    }
}

private fun startRecording(
    context: Context,
    setRecorder: (MediaRecorder) -> Unit,
    setFile: (File) -> Unit,
    setRecording: (Boolean) -> Unit,
    setStatus: (String) -> Unit
) {
    try {
        val file = File(context.cacheDir, "recording_${System.currentTimeMillis()}.m4a")
        val r = MediaRecorder().apply {
            setAudioSource(MediaRecorder.AudioSource.MIC)
            setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
            setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
            setOutputFile(file.absolutePath)
            prepare()
            start()
        }
        setRecorder(r)
        setFile(file)
        setRecording(true)
        setStatus("در حال ضبط...")
    } catch (e: Exception) {
        setStatus("خطا در ضبط: ${e.message}")
    }
}

private suspend fun identifyFile(
    context: Context,
    file: File,
    setBusy: (Boolean) -> Unit,
    setNotBusy: (Boolean) -> Unit,
    setStatus: (String) -> Unit,
    setResult: (AudDResult?) -> Unit
) {
    setBusy(true)
    setStatus("در حال شناسایی...")
    val res = AudD.recognizeFile(context, file)
    setNotBusy(false)
    res.onSuccess { r ->
        setResult(r)
        setStatus(if (r == null) "آهنگی یافت نشد" else "شناسایی شد")
    }.onFailure { e ->
        setStatus("خطا: ${e.message}")
    }
}

private suspend fun identifyUri(
    context: Context,
    uri: Uri,
    setBusy: (Boolean) -> Unit,
    setNotBusy: (Boolean) -> Unit,
    setStatus: (String) -> Unit,
    setResult: (AudDResult?) -> Unit
) {
    setBusy(true)
    setStatus("در حال آماده‌سازی فایل...")
    val file = File(context.cacheDir, "picked_${System.currentTimeMillis()}.audio")
    try {
        context.contentResolver.openInputStream(uri)?.use { input ->
            file.outputStream().use { output -> input.copyTo(output) }
        }
    } catch (e: Exception) {
        setNotBusy(false)
        setStatus("خطا در خواندن فایل: ${e.message}")
        return
    }
    identifyFile(context, file, setBusy, setNotBusy, setStatus, setResult)
}

private suspend fun identifyLink(
    context: Context,
    url: String,
    setBusy: (Boolean) -> Unit,
    setNotBusy: (Boolean) -> Unit,
    setStatus: (String) -> Unit,
    setResult: (AudDResult?) -> Unit
) {
    setBusy(true)
    setStatus("در حال استخراج صدا از لینک...")
    Extractor.init(context)
    val audioUrlRes = Extractor.extractAudioUrl(context, url.trim())
    val audioUrl = audioUrlRes.getOrElse { e ->
        setNotBusy(false)
        setStatus("خطا در استخراج: ${e.message}")
        return
    }
    setStatus("در حال دانلود صدا...")
    val file = File(context.cacheDir, "link_${System.currentTimeMillis()}.audio")
    val dlRes = Extractor.downloadToFile(context, audioUrl, file)
    val downloaded = dlRes.getOrElse { e ->
        setNotBusy(false)
        setStatus("خطا در دانلود: ${e.message}")
        return
    }
    identifyFile(context, downloaded, setBusy, setNotBusy, setStatus, setResult)
}
