let warned = false;

export function canSpeak(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function speak(text: string, rate = 1): boolean {
  if (!canSpeak()) {
    if (!warned) {
      warned = true;
      console.warn('Speech synthesis is not available in this browser.');
    }
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = Math.min(1.6, Math.max(0.4, rate));
    utterance.pitch = 1;
    const voices = window.speechSynthesis.getVoices();
    const english = voices.find((v) => /^en[-_]/i.test(v.lang));
    if (english) utterance.voice = english;
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function normalizeAnswer(value: string): string {
  return value
    .toLowerCase()
    .replace(/[.,!?;:'"’]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
