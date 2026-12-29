export const CLIP_SECONDS = 12;
export const CLIP_RATE = 16000;

type AudioContextCtor = typeof AudioContext;

function getAudioContext(): AudioContext {
  const Ctor: AudioContextCtor | undefined =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext;
  if (!Ctor) throw new Error('unsupported');
  return new Ctor();
}

/** Decodes any audio or video file the browser understands into raw PCM. */
export async function decodeAudio(blob: Blob): Promise<AudioBuffer> {
  const data = await blob.arrayBuffer();
  const ctx = getAudioContext();
  try {
    return await ctx.decodeAudioData(data);
  } finally {
    void ctx.close();
  }
}

export function encodeWav(samples: Float32Array, sampleRate: number): Blob {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(buffer);
  const writeString = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + samples.length * 2, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, 'data');
  view.setUint32(40, samples.length * 2, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

/**
 * Cuts `seconds` of audio starting at `startSec`, mixes to mono and resamples
 * to 16 kHz. The result is a small WAV file (about 380 KB for 12 seconds)
 * that fits comfortably under the 10 MB upload limit.
 */
export function audioBufferToClip(buffer: AudioBuffer, startSec = 0, seconds = CLIP_SECONDS): Blob {
  const available = buffer.duration - startSec;
  if (startSec < 0 || available < 0.5) throw new Error('start_too_late');

  const srcRate = buffer.sampleRate;
  const channelCount = Math.min(buffer.numberOfChannels, 2);
  const channels: Float32Array[] = [];
  for (let c = 0; c < channelCount; c++) channels.push(buffer.getChannelData(c));

  const startSample = Math.floor(startSec * srcRate);
  const remainingFrames = buffer.length - startSample;
  const outFrames = Math.min(Math.floor(seconds * CLIP_RATE), Math.floor((remainingFrames / srcRate) * CLIP_RATE));
  const samples = new Float32Array(Math.max(1, outFrames));
  const ratio = srcRate / CLIP_RATE;

  for (let i = 0; i < outFrames; i++) {
    const from = startSample + Math.floor(i * ratio);
    const next = startSample + Math.floor((i + 1) * ratio);
    const to = Math.min(buffer.length, Math.max(next, from + 1));
    let sum = 0;
    let count = 0;
    for (let c = 0; c < channelCount; c++) {
      const data = channels[c];
      for (let j = from; j < to; j++) {
        sum += data[j];
        count++;
      }
    }
    samples[i] = count > 0 ? sum / count : 0;
  }

  return encodeWav(samples, CLIP_RATE);
}

export async function toWavClip(blob: Blob, startSec = 0, seconds = CLIP_SECONDS): Promise<Blob> {
  const buffer = await decodeAudio(blob);
  return audioBufferToClip(buffer, startSec, seconds);
}
