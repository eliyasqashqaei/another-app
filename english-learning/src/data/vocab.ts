import { ALL_WORDS } from './curriculum';
import type { Word } from '../types';

export const WORDS: Word[] = ALL_WORDS;

const WORD_MAP = new Map(WORDS.map((w) => [w.word.toLowerCase(), w]));

export function lookupWord(raw: string): Word | null {
  const key = raw.toLowerCase().replace(/[^a-z'-]/g, '');
  if (!key) return null;
  const direct = WORD_MAP.get(key);
  if (direct) return direct;
  const guesses = [key.replace(/ies$/, 'y'), key.replace(/ed$/, ''), key.replace(/s$/, ''), key.replace(/ing$/, '')];
  for (const g of guesses) {
    const hit = WORD_MAP.get(g);
    if (hit) return hit;
  }
  return null;
}
