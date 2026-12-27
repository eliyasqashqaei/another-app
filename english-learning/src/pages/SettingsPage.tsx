import { useRef, useState } from 'react';
import { useApp, defaultState } from '../lib/store';
import { downloadBackup, readBackupFile } from '../lib/backup';
import { LEVELS, type Level } from '../types';

export function SettingsPage() {
  const { state, updateSettings, resetProgress, replaceState, setLevel } = useApp();
  const [message, setMessage] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const restore = async (file?: File) => {
    if (!file) return;
    try {
      replaceState(await readBackupFile(file));
      setMessage('پشتیبان بازیابی شد.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'بازیابی ناموفق بود.');
    }
    setTimeout(() => setMessage(''), 3000);
  };

  const lessonCount = Object.keys(state.completed).length;
  const cardCount = Object.keys(state.cards).length;

  return (
    <div className="page">
      <header className="page-head">
        <h1>تنظیمات</h1>
        <p className="muted">همهٔ داده‌ها فقط روی همین دستگاه ذخیره می‌شوند.</p>
      </header>

      {message && <div className="toast">{message}</div>}

      <section className="card settings-card">
        <h2>ظاهر و صدا</h2>
        <div className="setting-row">
          <div>
            <strong>تم</strong>
            <small className="muted">روشن یا تیره</small>
          </div>
          <button
            className="btn"
            onClick={() => updateSettings({ theme: state.settings.theme === 'dark' ? 'light' : 'dark' })}
          >
            {state.settings.theme === 'dark' ? '☀️ روشن' : '🌙 تیره'}
          </button>
        </div>
        <div className="setting-row">
          <div>
            <strong>سرعت پخش صدا</strong>
            <small className="muted">برای دیکته و تلفظ: {state.settings.speechRate.toFixed(1)}×</small>
          </div>
          <input
            type="range"
            min={0.5}
            max={1.5}
            step={0.1}
            value={state.settings.speechRate}
            onChange={(e) => updateSettings({ speechRate: Number(e.target.value) })}
          />
        </div>
      </section>

      <section className="card settings-card">
        <h2>یادگیری</h2>
        <div className="setting-row">
          <div>
            <strong>باز کردن همهٔ درس‌ها</strong>
            <small className="muted">برای تست آزادانه و بدون قفل</small>
          </div>
          <label className="switch">
            <input
              type="checkbox"
              checked={state.settings.unlockAll}
              onChange={(e) => updateSettings({ unlockAll: e.target.checked })}
            />
            <span />
          </label>
        </div>
        <div className="setting-row">
          <div>
            <strong>هدف روزانه</strong>
            <small className="muted">{state.dailyXp} از {state.dailyGoal} XP امروز</small>
          </div>
          <select
            className="select"
            value={state.dailyGoal}
            onChange={(e) => {
              const goal = Number(e.target.value);
              replaceState({ ...state, dailyGoal: goal });
            }}
          >
            {[30, 50, 80, 120].map((g) => (
              <option key={g} value={g}>
                {g} XP
              </option>
            ))}
          </select>
        </div>
        <div className="setting-row">
          <div>
            <strong>سطح دستی</strong>
            <small className="muted">سطح فعلی: {state.level}</small>
          </div>
          <div className="chips">
            {LEVELS.map((lvl: Level) => (
              <button
                key={lvl}
                className={`chip ${state.level === lvl ? 'selected' : ''}`}
                onClick={() => setLevel(lvl)}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="card settings-card">
        <h2>پشتیبان‌گیری و بازیابی</h2>
        <p className="muted">
          فایل JSON شامل XP، کارت‌ها، نشانک‌ها و تنظیمات است. آن را جای امن نگه دار.
        </p>
        <div className="row gap wrap">
          <button className="btn primary" onClick={() => downloadBackup(state)}>
            ⬇️ خروجی JSON
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            ⬆️ ورودی JSON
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

      <section className="card settings-card">
        <h2>وضعیت داده‌ها</h2>
        <ul className="stat-list">
          <li>کل XP: {state.xp}</li>
          <li>روزهای استمرار: {state.streak}</li>
          <li>درس‌های کامل‌شده: {lessonCount}</li>
          <li>کارت‌های لاینر: {cardCount}</li>
          <li>نشانک‌ها: {state.bookmarks.length}</li>
        </ul>
        <div className="row gap wrap">
          <button className="btn danger" onClick={() => setConfirmReset(true)}>
            🗑️ ریست پیشرفت محلی
          </button>
        </div>
        {confirmReset && (
          <div className="confirm-box">
            <p>همهٔ پیشرفت پاک شود؟ این کار برگشت‌پذیر نیست.</p>
            <div className="row gap">
              <button
                className="btn danger"
                onClick={() => {
                  resetProgress();
                  setConfirmReset(false);
                  setMessage('پیشرفت ریست شد.');
                }}
              >
                بله، پاک کن
              </button>
              <button className="btn ghost" onClick={() => setConfirmReset(false)}>
                انصراف
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="card settings-card">
        <h2>دربارهٔ داده‌های نمونه</h2>
        <p className="muted">
          این نسخه با ۱۰ درس، ۴ داستان و ۳۲ واژه به‌صورت آماده پر شده است. همهٔ بخش‌ها از ابتدا قابل استفاده‌اند.
          هیچ لاگین، حساب کاربری یا پرداختی وجود ندارد.
        </p>
      </section>
    </div>
  );
}
