import type { CourseLevel, CourseLesson, Level, Word } from '../types';
import data from './courses.json';

export const LEVEL_META: Record<Level, { title: string; subtitle: string }> = {
  A1: { title: 'سطح مقدماتی ۱', subtitle: 'شروع از صفر: سلام و احوال‌پرسی، خانواده، خرید و زندگی روزمره' },
  A2: { title: 'سطح مقدماتی ۲', subtitle: 'گذشتهٔ ساده، برنامه‌ها، سفر و تجربه‌های روزمره' },
  B1: { title: 'سطح متوسط ۱', subtitle: 'حال کامل، نظر دادن، کار و ارتباط روزمره' },
  B2: { title: 'سطح متوسط ۲', subtitle: 'شرطی‌ها، مجهول، بحث کردن و واژگان حرفه‌ای' },
  C1: { title: 'سطح پیشرفته', subtitle: 'ساختارهای پیشرفته، اصطلاح‌ها و بیان دقیق' },
};

/** 5 levels, 15 lessons each, 20 words per lesson (1500 words in total). */
export const COURSES: CourseLevel[] = (data as { levels: CourseLevel[] }).levels;

export const ALL_LESSONS: CourseLesson[] = COURSES.flatMap((c) => c.lessons);

export function courseOf(level: Level): CourseLevel {
  return COURSES.find((c) => c.level === level) ?? COURSES[0];
}

export function findLesson(id: string): CourseLesson | undefined {
  return ALL_LESSONS.find((l) => l.id === id);
}

export const ALL_WORDS: Word[] = ALL_LESSONS.flatMap((lesson) =>
  lesson.words.map((w) => ({
    word: w.word,
    fa: w.fa,
    example: w.example,
    level: lesson.level,
  })),
);

export const WORD_COUNT = ALL_WORDS.length;
