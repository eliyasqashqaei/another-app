import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';

let warned = false;
let voicesReady = false;

export function canSpeak(): boolean {
  return Capacitor.isNativePlatform() || (typeof window !== 'undefined' && 'speechSynthesis' in window);
}

function clampRate(rate: number): number {
  return Math.min(1.6, Math.max(0.4, rate));
}

function isNative(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/** Load the browser voice list early. Some browsers fill it asynchronously. */
export function primeVoices(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const load = () => {
    if (window.speechSynthesis.getVoices().length > 0) voicesReady = true;
  };
  load();
  window.speechSynthesis.addEventListener?.('voiceschanged', load);
}

function englishVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return undefined;
  return (
    voices.find((v) => /^en[-_]US/i.test(v.lang)) ||
    voices.find((v) => /^en[-_]GB/i.test(v.lang)) ||
    voices.find((v) => /^en/i.test(v.lang))
  );
}

function speakOnWeb(text: string, rate: number): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    if (synth.paused) synth.resume();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = clampRate(rate);
    utterance.pitch = 1;
    utterance.volume = 1;
    const voice = englishVoice();
    if (voice) utterance.voice = voice;
    utterance.onerror = () => {
      if (!warned) {
        warned = true;
        console.warn('Speech playback failed in this browser.');
      }
    };
    synth.speak(utterance);
    // Chrome on Android sometimes drops the first call while the engine starts.
    if (synth.pending && !synth.speaking) {
      window.setTimeout(() => {
        if (!synth.speaking) synth.speak(utterance);
      }, 250);
    }
    return true;
  } catch {
    return false;
  }
}

export async function speak(text: string, rate = 1): Promise<boolean> {
  if (!text.trim()) return false;
  if (isNative()) {
    try {
      await TextToSpeech.stop();
    } catch {
      /* nothing to stop */
    }
    try {
      await TextToSpeech.speak({
        text,
        lang: 'en-US',
        rate: clampRate(rate),
        pitch: 1.0,
        volume: 1.0,
        category: 'playback',
      });
      return true;
    } catch (err) {
      console.warn('Native text to speech failed, falling back to the browser.', err);
    }
  }
  const ok = speakOnWeb(text, rate);
  if (!ok && !warned) {
    warned = true;
    console.warn('Speech synthesis is not available in this browser.');
  }
  return ok;
}

export function stopSpeaking(): void {
  if (isNative()) {
    void TextToSpeech.stop().catch(() => undefined);
    return;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

export function speechAvailable(): boolean {
  return isNative() || (typeof window !== 'undefined' && 'speechSynthesis' in window && voicesReady);
}

export function normalizeAnswer(value: string): string {
  return value
    .toLowerCase()
    .replace(/[.,!?;:'"’]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
