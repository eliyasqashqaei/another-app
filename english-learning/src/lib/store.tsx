import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { AppState, Card, Level, Settings } from '../types';
import { LEVELS } from '../types';
import { UNITS, ALL_LESSONS } from '../data/lessons';

const KEY = 'english-learning:v1';
const pad = (n: number) => String(n).padStart(2, '0');

export function todayStr(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const BOX_DAYS = [0, 1, 2, 4, 7, 15];

export function addDays(iso: string, days: number): string {
  const d = new Date(iso);
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

export function addMinutes(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() + minutes * 60000).toISOString();
}

const DEFAULT_SETTINGS: Settings = {
  unlockAll: false,
  speechRate: 1,
  theme: 'light',
  apiKey: '',
  apiModel: 'gpt-4o-mini',
};

export function defaultState(): AppState {
  return {
    xp: 0,
    level: 'A1',
    streak: 0,
    lastActive: null,
    dailyDate: todayStr(),
    dailyXp: 0,
    dailyGoal: 50,
    completed: {},
    cards: {},
    bookmarks: [],
    placement: null,
    quizLog: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function loadState(): AppState {
  const base = defaultState();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<AppState>;
    return {
      ...base,
      ...parsed,
      settings: { ...base.settings, ...(parsed.settings ?? {}) },
      completed: parsed.completed ?? {},
      cards: parsed.cards ?? {},
      bookmarks: parsed.bookmarks ?? [],
      quizLog: parsed.quizLog ?? [],
    };
  } catch {
    return base;
  }
}

function normalizeDaily(state: AppState): AppState {
  const today = todayStr();
  if (state.dailyDate === today) return state;
  return { ...state, dailyDate: today, dailyXp: 0 };
}

interface Ctx {
  state: AppState;
  addXp: (n: number) => void;
  completeLesson: (lessonId: string, accuracy: number, xp: number) => void;
  setLevel: (level: Level) => void;
  savePlacement: (level: Level, correct: number, total: number) => void;
  addCard: (input: { id: string; word: string; fa: string; ipa?: string; pos?: string; example?: string }) => boolean;
  rateCard: (id: string, rating: 'again' | 'hard' | 'good' | 'easy') => void;
  removeCard: (id: string) => void;
  toggleBookmark: (id: string) => void;
  logQuiz: (category: string, correct: number, total: number) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  resetProgress: () => void;
  replaceState: (next: AppState) => void;
}

const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => normalizeDaily(loadState()));

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(state));
    } catch {
      /* storage full or blocked */
    }
  }, [state]);

  useEffect(() => {
    document.documentElement.dataset.theme = state.settings.theme;
  }, [state.settings.theme]);

  const touchStreak = useCallback((s: AppState): AppState => {
    const today = todayStr();
    if (s.lastActive === today) return s;
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const streak = s.lastActive === todayStr(yesterday) ? s.streak + 1 : 1;
    return { ...s, streak, lastActive: today };
  }, []);

  const addXp = useCallback(
    (n: number) => {
      setState((s0) => {
        const s = normalizeDaily(s0);
        return { ...touchStreak(s), xp: s.xp + n, dailyXp: s.dailyXp + n };
      });
    },
    [touchStreak],
  );

  const completeLesson = useCallback(
    (lessonId: string, accuracy: number, xp: number) => {
      setState((s0) => {
        const s = normalizeDaily(s0);
        const lesson = ALL_LESSONS.find((l) => l.id === lessonId);
        const unit = lesson ? UNITS.find((u) => u.id === lesson.unitId) : undefined;
        let level = s.level;
        if (unit && LEVELS.indexOf(unit.level) > LEVELS.indexOf(level) && unit.lessons.every((l) => l.id === lessonId || s.completed[l.id] !== undefined)) {
          level = unit.level;
        }
        return {
          ...touchStreak(s),
          xp: s.xp + xp,
          dailyXp: s.dailyXp + xp,
          level,
          completed: { ...s.completed, [lessonId]: Math.max(s.completed[lessonId] ?? 0, Math.round(accuracy)) },
        };
      });
    },
    [touchStreak],
  );

  const setLevel = useCallback((level: Level) => setState((s) => ({ ...s, level })), []);

  const savePlacement = useCallback(
    (level: Level, correct: number, total: number) => {
      setState((s) => ({
        ...touchStreak(s),
        level: LEVELS.indexOf(level) > LEVELS.indexOf(s.level) ? level : s.level,
        placement: { level, correct, total, at: new Date().toISOString() },
      }));
    },
    [touchStreak],
  );

  const addCard: Ctx['addCard'] = useCallback((input) => {
    let added = false;
    setState((s) => {
      if (s.cards[input.id]) return s;
      added = true;
      const card: Card = {
        ...input,
        box: 1,
        due: new Date().toISOString(),
        addedAt: new Date().toISOString(),
        correct: 0,
        wrong: 0,
      };
      return { ...s, cards: { ...s.cards, [input.id]: card } };
    });
    return added;
  }, []);

  const rateCard = useCallback((id: string, rating: 'again' | 'hard' | 'good' | 'easy') => {
    setState((s) => {
      const card = s.cards[id];
      if (!card) return s;
      let box = card.box;
      let due = new Date().toISOString();
      if (rating === 'again') {
        box = 1;
        due = addMinutes(new Date().toISOString(), 10);
      } else if (rating === 'hard') {
        box = Math.max(1, card.box);
        due = addDays(new Date().toISOString(), 1);
      } else if (rating === 'good') {
        box = Math.min(5, card.box + 1);
        due = addDays(new Date().toISOString(), BOX_DAYS[box] ?? 15);
      } else {
        box = Math.min(5, card.box + 2);
        due = addDays(new Date().toISOString(), BOX_DAYS[box] ?? 15);
      }
      return {
        ...s,
        xp: s.xp + 2,
        dailyXp: s.dailyXp + 2,
        cards: {
          ...s.cards,
          [id]: {
            ...card,
            box,
            due,
            correct: card.correct + (rating === 'again' ? 0 : 1),
            wrong: card.wrong + (rating === 'again' ? 1 : 0),
          },
        },
      };
    });
  }, []);

  const removeCard = useCallback((id: string) => {
    setState((s) => {
      const next = { ...s.cards };
      delete next[id];
      return { ...s, cards: next };
    });
  }, []);

  const toggleBookmark = useCallback((id: string) => {
    setState((s) => ({
      ...s,
      bookmarks: s.bookmarks.includes(id) ? s.bookmarks.filter((b) => b !== id) : [...s.bookmarks, id],
    }));
  }, []);

  const logQuiz = useCallback((category: string, correct: number, total: number) => {
    setState((s) => ({
      ...s,
      quizLog: [...s.quizLog.slice(-19), { at: new Date().toISOString(), category, correct, total }],
    }));
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setState((s) => ({ ...s, settings: { ...s.settings, ...patch } }));
  }, []);

  const resetProgress = useCallback(() => {
    setState((s) => {
      const fresh = defaultState();
      fresh.settings = { ...s.settings };
      return fresh;
    });
  }, []);

  const replaceState = useCallback((next: AppState) => {
    setState({ ...defaultState(), ...next, settings: { ...DEFAULT_SETTINGS, ...next.settings } });
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      state,
      addXp,
      completeLesson,
      setLevel,
      savePlacement,
      addCard,
      rateCard,
      removeCard,
      toggleBookmark,
      logQuiz,
      updateSettings,
      resetProgress,
      replaceState,
    }),
    [state, addXp, completeLesson, setLevel, savePlacement, addCard, rateCard, removeCard, toggleBookmark, logQuiz, updateSettings, resetProgress, replaceState],
  );

  return <AppCtx.Provider value={value}>{children}</AppCtx.Provider>;
}

export function useApp(): Ctx {
  const ctx = useContext(AppCtx);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
