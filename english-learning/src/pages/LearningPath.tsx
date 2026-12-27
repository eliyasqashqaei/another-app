import { useMemo, useRef, useState } from 'react';
import { UNITS } from '../data/lessons';
import { useApp } from '../lib/store';
import { downloadBackup, readBackupFile } from '../lib/backup';
import type { Page } from '../App';

const KIND_LABEL: Record<string, string> = {
  grammar: 'گرامر',
  vocab: 'واژگان',
  listening: 'شنیدار',
  reading: 'درک مطلب',
};

export function LearningPath({ onOpenLesson, onGo }: { onOpenLesson: (id: string) => void; onGo: (p: Page) => void }) {
  const { state, replaceState, savePlacement } = useApp();
  const [message, setMessage] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const [showPlacement, setShowPlacement] = useState(() => {
    return !state.placement && localStorage.getItem('english-learning:placement-dismissed') !== '1';
  });

  const orderedLessons = useMemo(() => UNITS.flatMap((u) => u.lessons.map((l) => l.id)), []);
  const isUnlocked = (lessonId: string) => {
    if (state.settings.unlockAll) return true;
    const idx = orderedLessons.indexOf(lessonId);
    if (idx <= 0) return true;
    return state.completed[orderedLessons[idx - 1]] !== undefined;
  };

  const doneCount = Object.keys(state.completed).length;
  const totalLessons = orderedLessons.length;
  const dailyPct = Math.min(1, state.dailyXp / Math.max(1, state.dailyGoal));
  const ring = 2 * Math.PI * 26;

  const restore = async (file?: File) => {
    if (!file) return;
    try {
      const next = await readBackupFile(file);
      replaceState(next);
      setMessage('پشتیبان با موفقیت بازیابی شد.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'بازیابی ناموفق بود.');
    }
  };

  return (
    <div className="page">
      <section className="stats-bar card">
        <div className="stat-block">
          <span className="stat-label">سطح فعلی</span>
          <strong className="stat-value">{state.level}</strong>
        </div>
        <div className="stat-block">
          <span className="stat-label">روزهای استمرار</span>
          <strong className="stat-value">🔥 {state.streak}</strong>
        </div>
        <div className="stat-block">
          <span className="stat-label">کل XP</span>
          <strong className="stat-value">⭐ {state.xp}</strong>
        </div>
        <div className="ring-block">
          <svg width="64" height="64" viewBox="0 0 64 64" className="goal-ring" aria-label="پیشرفت هدف روزانه">
            <circle cx="32" cy="32" r="26" className="ring-bg" />
            <circle
              cx="32"
              cy="32"
              r="26"
              className="ring-fg"
              strokeDasharray={ring}
              strokeDashoffset={ring * (1 - dailyPct)}
            />
          </svg>
          <div className="ring-text">
            <strong>{state.dailyXp}</strong>
            <small>از {state.dailyGoal} XP</small>
          </div>
        </div>
        <div className="stat-actions">
          <button className="btn ghost" onClick={() => downloadBackup(state)}>
            ⬇️ پشتیبان JSON
          </button>
          <button className="btn ghost" onClick={() => fileRef.current?.click()}>
            ⬆️ بازیابی
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => restore(e.target.files?.[0])}
          />
        </div>
      </section>

      {message && <div className="toast">{message}</div>}

      {showPlacement && (
        <div className="modal-backdrop">
          <div className="modal card">
            <h2>اولین بازدید خوش آمدی 👋</h2>
            <p className="muted">
              می‌توانی اول سطحت را مشخص کنی تا درس‌ها مناسب تو باز شوند، یا مستقیم شروع کنی. همه‌چیز محلی ذخیره می‌شود و
              اجباری نیست.
            </p>
            <div className="row gap">
              <button className="btn primary" onClick={() => { setShowPlacement(false); onGo('practice'); }}>
                رفتن به آزمون تعیین سطح
              </button>
              <button
                className="btn ghost"
                onClick={() => {
                  localStorage.setItem('english-learning:placement-dismissed', '1');
                  setShowPlacement(false);
                  savePlacement(state.level, 0, 0);
                }}
              >
                فعلاً رد کن
              </button>
            </div>
          </div>
        </div>
      )}

      <section className="path-header">
        <div>
          <h1>مسیر آموزشی</h1>
          <p className="muted">
            {doneCount} از {totalLessons} درس کامل شده
          </p>
        </div>
        <div className="progress-inline">
          <div className="bar">
            <span style={{ width: `${(doneCount / totalLessons) * 100}%` }} />
          </div>
        </div>
      </section>

      <div className="units">
        {UNITS.map((unit, ui) => {
          const unitDone = unit.lessons.filter((l) => state.completed[l.id] !== undefined).length;
          const unitUnlocked = state.settings.unlockAll || ui === 0 || unit.lessons.some((l) => isUnlocked(l.id));
          return (
            <section key={unit.id} className={`unit card ${unitUnlocked ? '' : 'locked'}`}>
              <div className="unit-head">
                <div className={`level-badge lvl-${unit.level.toLowerCase()}`}>{unit.level}</div>
                <div className="unit-titles">
                  <h2>{unit.title}</h2>
                  <p className="muted">{unit.description}</p>
                </div>
                <div className="unit-progress">
                  {unitDone}/{unit.lessons.length}
                </div>
              </div>

              <div className="lesson-list">
                {unit.lessons.map((lesson, li) => {
                  const done = state.completed[lesson.id] !== undefined;
                  const unlocked = isUnlocked(lesson.id);
                  return (
                    <button
                      key={lesson.id}
                      className={`lesson-row ${done ? 'done' : ''} ${unlocked ? '' : 'locked'}`}
                      disabled={!unlocked}
                      onClick={() => onOpenLesson(lesson.id)}
                    >
                      <span className="lesson-dot">{done ? '✓' : unlocked ? li + 1 : '🔒'}</span>
                      <span className="lesson-info">
                        <strong>{lesson.title}</strong>
                        <small>
                          {KIND_LABEL[lesson.kind]} · {lesson.steps.length} مرحله
                        </small>
                      </span>
                      <span className="lesson-xp">+{lesson.xp} XP</span>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>

      <section className="tips card">
        <h3>چطور سریع‌تر پیشرفت کنی؟</h3>
        <ul>
          <li>هر روز ۱۰ دقیقه تمرین کن تا استمرار (Streak) از دست نرود.</li>
          <li>کلمات ناآشنا را از داستان‌ها به جعبهٔ لایتنر اضافه کن.</li>
          <li>در تنظیمات می‌توانی «باز کردن همهٔ درس‌ها» را فعال کنی.</li>
        </ul>
      </section>
    </div>
  );
}
