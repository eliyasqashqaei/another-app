import { useState } from 'react';
import { useApp } from './lib/store';
import { LearningPath } from './pages/LearningPath';
import { LessonRunner } from './pages/LessonRunner';
import { Practice } from './pages/Practice';
import { Reader } from './pages/Reader';
import { Vocabulary } from './pages/Vocabulary';
import { Tutor } from './pages/Tutor';
import { SettingsPage } from './pages/SettingsPage';

export type Page = 'home' | 'practice' | 'stories' | 'vocab' | 'tutor' | 'settings';

const NAV: { id: Page; label: string; icon: string }[] = [
  { id: 'home', label: 'مسیر آموزشی', icon: '🏠' },
  { id: 'practice', label: 'تمرین', icon: '🎯' },
  { id: 'stories', label: 'داستان‌ها', icon: '📖' },
  { id: 'vocab', label: 'واژگان', icon: '🗂️' },
  { id: 'tutor', label: 'دستیار', icon: '🤖' },
];

export function App() {
  const { state, updateSettings } = useApp();
  const [page, setPage] = useState<Page>('home');
  const [lessonId, setLessonId] = useState<string | null>(null);

  const go = (next: Page) => {
    setPage(next);
    setLessonId(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (lessonId) {
    return <LessonRunner lessonId={lessonId} onClose={() => setLessonId(null)} />;
  }

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">EL</span>
          <div>
            <strong>English Learning</strong>
            <small>یادگیری هوشمند انگلیسی</small>
          </div>
        </div>
        <nav className="side-nav">
          {NAV.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${page === item.id ? 'active' : ''}`}
              onClick={() => go(item.id)}
            >
              <span aria-hidden>{item.icon}</span>
              {item.label}
            </button>
          ))}
          <button className={`nav-item ${page === 'settings' ? 'active' : ''}`} onClick={() => go('settings')}>
            <span aria-hidden>⚙️</span>
            تنظیمات
          </button>
        </nav>
        <div className="side-foot">
          <div className="level-chip">سطح {state.level}</div>
          <small>بدون ثبت‌نام — ذخیرهٔ محلی</small>
        </div>
      </aside>

      <div className="app-body">
        <header className="topbar">
          <div className="topbar-title">English Learning</div>
          <div className="topbar-actions">
            <span className="mini-badge">🔥 {state.streak}</span>
            <span className="mini-badge">⭐ {state.xp} XP</span>
            <button
              className="icon-btn"
              title="تغییر تم"
              onClick={() => updateSettings({ theme: state.settings.theme === 'dark' ? 'light' : 'dark' })}
            >
              {state.settings.theme === 'dark' ? '☀️' : '🌙'}
            </button>
            <button className="icon-btn" title="تنظیمات" onClick={() => go('settings')}>
              ⚙️
            </button>
          </div>
        </header>

        <main className="main">
          {page === 'home' && <LearningPath onOpenLesson={setLessonId} onGo={go} />}
          {page === 'practice' && <Practice />}
          {page === 'stories' && <Reader />}
          {page === 'vocab' && <Vocabulary />}
          {page === 'tutor' && <Tutor />}
          {page === 'settings' && <SettingsPage />}
        </main>
      </div>

      <nav className="bottom-nav">
        {NAV.map((item) => (
          <button key={item.id} className={`bn-item ${page === item.id ? 'active' : ''}`} onClick={() => go(item.id)}>
            <span aria-hidden>{item.icon}</span>
            <small>{item.label}</small>
          </button>
        ))}
      </nav>
    </div>
  );
}
