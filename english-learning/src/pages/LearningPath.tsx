import { useMemo, useState } from 'react';
import { COURSES, LEVEL_META } from '../data/curriculum';
import { useApp } from '../lib/store';
import type { Level } from '../types';
import type { Page } from '../App';

const HEX_COLORS = ['#f6b21b', '#a8b400', '#19b8a6', '#38b6f0', '#d61f5c', '#f6b21b'];

export function LearningPath({ onOpenLesson, onGo }: { onOpenLesson: (id: string) => void; onGo: (p: Page) => void }) {
  const { state } = useApp();
  const [level, setLevel] = useState<Level>(state.level);
  const [pickerOpen, setPickerOpen] = useState(false);

  const course = useMemo(() => COURSES.find((c) => c.level === level) ?? COURSES[0], [level]);
  const done = course.lessons.filter((l) => state.completed[l.id] !== undefined).length;

  return (
    <div className="page path-page">
      <section className="path-top">
        <div className="path-top-row">
          <span className="pill small">روزهای پشت‌سرهم 🔥 {state.streak}</span>
          <span className="pill small">⭐ {state.xp} XP</span>
          <button className="btn ghost small" onClick={() => onGo('vocab')}>
            واژه‌نامه
          </button>
        </div>

        <button className="level-switch" onClick={() => setPickerOpen(true)}>
          <span>
            <strong>{course.title}</strong>
            <small className="ltr">{course.level}</small>
          </span>
          <span className="chevron">⌄</span>
        </button>

        <div className="level-progress">
          <div className="bar">
            <span style={{ width: `${(done / Math.max(1, course.lessons.length)) * 100}%` }} />
          </div>
          <small className="muted">
            {done} از {course.lessons.length} درس کامل شده · هر درس ۲۰ واژه، یک مکالمه و یک گرامر
          </small>
        </div>
      </section>

      {pickerOpen && (
        <div className="modal-backdrop" onClick={() => setPickerOpen(false)}>
          <div className="level-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="level-sheet-head">
              <strong>انتخاب سطح</strong>
              <button className="icon-btn" onClick={() => setPickerOpen(false)} aria-label="بستن">
                ✕
              </button>
            </div>
            {COURSES.map((c) => {
              const lessonsDone = c.lessons.filter((l) => state.completed[l.id] !== undefined).length;
              return (
                <button
                  key={c.level}
                  className={`level-option ${c.level === level ? 'active' : ''}`}
                  onClick={() => {
                    setLevel(c.level);
                    setPickerOpen(false);
                  }}
                >
                  <span className="level-option-code ltr">{c.level}</span>
                  <span className="level-option-text">
                    <strong>{LEVEL_META[c.level].title}</strong>
                    <small className="muted">{LEVEL_META[c.level].subtitle}</small>
                  </span>
                  <span className="muted small">
                    {lessonsDone}/{c.lessons.length}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <ol className="lesson-list">
        {course.lessons.map((lesson, i) => {
          const isDone = state.completed[lesson.id] !== undefined;
          const color = HEX_COLORS[i % HEX_COLORS.length];
          return (
            <li key={lesson.id}>
              <button className={`lesson-row ${isDone ? 'done' : ''}`} onClick={() => onOpenLesson(lesson.id)}>
                <span className="hexagon" style={{ background: color }}>
                  {isDone ? '✓' : lesson.number}
                </span>
                <span className="lesson-text">
                  <small className="ltr lesson-label">Lesson {lesson.number}</small>
                  <strong className="ltr lesson-en">{lesson.title}</strong>
                  <small className="muted">{lesson.titleFa}</small>
                </span>
                <span className="lesson-side">
                  <span className="pill tiny">۲۰ واژه</span>
                  {isDone && <span className="done-mark">✓ تمام</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <p className="muted center-text small">
        هر درس سه بخش دارد: واژگان، مکالمه و گرامر. هیچ آزمونی در مسیر نیست؛ فقط یادگیری.
      </p>
    </div>
  );
}
