export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';

export const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1'];

/* ---------- course content ---------- */

export interface WordEntry {
  word: string;
  fa: string;
  example: string;
  exampleFa: string;
  synonym?: { en: string; fa: string };
  antonym?: { en: string; fa: string };
}

export interface DialogueLine {
  speaker: string;
  en: string;
  fa: string;
}

export interface LessonDialogue {
  title: string;
  titleFa: string;
  lines: DialogueLine[];
}

export interface GrammarExample {
  en: string;
  fa: string;
  tag?: string;
}

export interface LessonGrammar {
  title: string;
  titleFa: string;
  points: string[];
  examples: GrammarExample[];
  tip?: string;
}

export interface CourseLesson {
  id: string;
  number: number;
  level: Level;
  title: string;
  titleFa: string;
  words: WordEntry[];
  dialogue: LessonDialogue;
  grammar: LessonGrammar;
}

export interface CourseLevel {
  level: Level;
  title: string;
  subtitle: string;
  lessons: CourseLesson[];
}

/* ---------- raw data format (compact) ---------- */

export interface RawLesson {
  title: string;
  titleFa: string;
  /** each row: word~fa~example~exampleFa~synonym~synonymFa~antonym~antonymFa */
  words: string[];
  dialogue: { title: string; titleFa: string; lines: string[] };
  grammar: { title: string; titleFa: string; points: string[]; examples: string[]; tip?: string };
}

export interface RawLevel {
  level: Level;
  lessons: RawLesson[];
}

/* ---------- legacy types used by extra pages ---------- */

export interface StepsHolder {
  kind: string;
  q?: string;
  options?: string[];
  answer?: number;
  explain?: string;
}

export interface Step {
  kind: 'mcq' | 'blank' | 'order' | 'dictation';
  q: string;
  options: string[];
  answer: number;
  explain: string;
}

export interface Unit {
  id: string;
  level: Level;
  title: string;
  description: string;
  lessons: {
    id: string;
    title: string;
    kind: string;
    xp: number;
    steps: {
      kind: 'mcq' | 'blank' | 'order' | 'dictation';
      q: string;
      options: string[];
      answer: number;
      explain: string;
    }[];
  }[];
}

export interface Word {
  word: string;
  ipa?: string;
  fa: string;
  pos?: string;
  example?: string;
  level: Level;
}

export interface Story {
  id: string;
  title: string;
  level: Level;
  minutes: number;
  summary: string;
  paragraphs: string[];
}

export interface QuizQuestion {
  id: string;
  category: 'grammar' | 'vocabulary' | 'reading' | 'listening';
  level: Level;
  q: string;
  options: string[];
  answer: number;
  explain: string;
  passage?: string;
}

export interface PlacementQuestion extends QuizQuestion {
  weight: number;
}

export interface Card {
  id: string;
  word: string;
  fa: string;
  ipa?: string;
  pos?: string;
  example?: string;
  box: number;
  due: string;
  addedAt: string;
  correct: number;
  wrong: number;
}

export interface Settings {
  unlockAll: boolean;
  speechRate: number;
  theme: 'light' | 'dark';
  apiKey: string;
  apiModel: string;
}

export interface PlacementResult {
  level: Level;
  correct: number;
  total: number;
  at: string;
}

export interface AppState {
  xp: number;
  level: Level;
  streak: number;
  lastActive: string | null;
  dailyDate: string;
  dailyXp: number;
  dailyGoal: number;
  completed: Record<string, number>;
  cards: Record<string, Card>;
  bookmarks: string[];
  placement: PlacementResult | null;
  quizLog: { at: string; category: string; correct: number; total: number }[];
  settings: Settings;
}
