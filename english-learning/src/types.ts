export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';

export const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'C1'];

export type Steps =
  | {
      kind: 'mcq';
      q: string;
      options: string[];
      answer: number;
      explain: string;
    }
  | {
      kind: 'blank';
      before: string;
      after: string;
      answer: string;
      hint: string;
      explain: string;
    }
  | {
      kind: 'order';
      words: string[];
      answer: string;
      explain: string;
    }
  | {
      kind: 'dictation';
      audio: string;
      answer: string;
      explain: string;
    };

export type Step = Steps;

export type LessonKind = 'grammar' | 'vocab' | 'listening' | 'reading';

export interface Lesson {
  id: string;
  title: string;
  kind: LessonKind;
  xp: number;
  steps: Step[];
}

export interface Unit {
  id: string;
  level: Level;
  title: string;
  description: string;
  lessons: Lesson[];
}

export interface Word {
  word: string;
  ipa: string;
  fa: string;
  pos: string;
  example: string;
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
