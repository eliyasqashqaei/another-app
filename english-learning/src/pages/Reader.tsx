import { useState } from 'react';
import { STORIES } from '../data/stories';
import { lookupWord } from '../data/vocab';
import { useApp } from '../lib/store';
import { speak } from '../lib/speech';
import type { Story, Word } from '../types';

interface Selection {
  raw: string;
  word: Word | null;
}

export function Reader() {
  const { state, addCard, toggleBookmark } = useApp();
  const [story, setStory] = useState<Story | null>(null);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [notice, setNotice] = useState('');

  const add = (raw: string, word: Word | null) => {
    if (!raw) return;
    const id = word ? word.word.toLowerCase() : raw.toLowerCase();
    const ok = addCard({
      id,
      word: word?.word ?? raw,
      fa: word?.fa ?? 'ترجمه در واژه‌نامهٔ داخلی موجود نیست',
      ipa: word?.ipa,
      pos: word?.pos,
      example: word?.example,
    });
    if (ok) setNotice(`«${word?.word ?? raw}» به جعبهٔ لاینر اضافه شد.`);
    else setNotice('این کارت قبلاً در جعبهٔ لاینر هست.');
    setTimeout(() => setNotice(''), 2500);
  };

  return (
    <div className="page">
      <div className="reader-head">
        <h1>داستان‌های کوتاه</h1>
        <p className="muted">روی هر کلمه بزن تا معنی، تلفظ و نقش دستوری را ببینی.</p>
        <span className="pill small">📚 {state.cards ? Object.keys(state.cards).length : 0} کارت در جعبهٔ لاینر</span>
      </div>

      {notice && <div className="toast">{notice}</div>}

      {!story && (
        <div className="story-grid">
          {STORIES.map((s) => (
            <article key={s.id} className="card story-card">
              <div className="row between">
                <span className={`level-badge lvl-${s.level.toLowerCase()}`}>{s.level}</span>
                <small className="muted">{s.minutes} دقیقه</small>
              </div>
              <h2 className="ltr">{s.title}</h2>
              <p className="muted">{s.summary}</p>
              <button className="btn primary" onClick={() => setStory(s)}>
                خواندن داستان
              </button>
            </article>
          ))}
        </div>
      )}

      {story && (
        <article className="card story-reader">
          <button className="btn ghost" onClick={() => setStory(null)}>
            ← بازگشت به لیست
          </button>
          <div className="row between story-title-row">
            <h2 className="ltr">{story.title}</h2>
            <span className={`level-badge lvl-${story.level.toLowerCase()}`}>{story.level}</span>
          </div>
          <button className="btn ghost small" onClick={() => speak(story.paragraphs.join(' '), state.settings.speechRate)}>
            🔊 خواندن کل داستان
          </button>
          <div className="story-text ltr">
            {story.paragraphs.map((p, pi) => (
              <p key={pi}>
                {splitWords(p).map((token, ti) => {
                  if (!/[A-Za-z]/.test(token)) return <span key={ti}>{token}</span>;
                  const clean = token.replace(/[^A-Za-z'-]/g, '');
                  return (
                    <button
                      key={ti}
                      className="word"
                      onClick={() => setSelection({ raw: clean, word: lookupWord(clean) })}
                    >
                      {token}
                    </button>
                  );
                })}
              </p>
            ))}
          </div>
        </article>
      )}

      {selection && (
        <div className="modal-backdrop" onClick={() => setSelection(null)}>
          <div className="modal card word-modal" onClick={(e) => e.stopPropagation()}>
            <div className="row between">
              <h2 className="ltr">{selection.word?.word ?? selection.raw}</h2>
              <button className="icon-btn" onClick={() => setSelection(null)}>✕</button>
            </div>
            {selection.word ? (
              <>
                <p className="ltr ipa">{selection.word.ipa}</p>
                <p className="fa-meaning">{selection.word.fa}</p>
                <p className="pill small">{selection.word.pos}</p>
                <p className="ltr example">“{selection.word.example}”</p>
              </>
            ) : (
              <p className="muted">این کلمه در واژه‌نامهٔ داخلی نیست. می‌توانی آن را در جعبهٔ لاینر ذخیره کنی و بعداً معنی آن را پر کنی.</p>
            )}
            <div className="row gap wrap">
              <button
                className="btn primary"
                onClick={() => speak(selection.word?.word ?? selection.raw, state.settings.speechRate)}
              >
                🔊 تلفظ
              </button>
              <button className="btn ghost" onClick={() => add(selection.raw, selection.word)}>
                ＋ افزودن به لاینر
              </button>
              <button
                className="btn ghost"
                onClick={() => toggleBookmark(selection.word?.word ?? selection.raw.toLowerCase())}
              >
                {state.bookmarks.includes((selection.word?.word ?? selection.raw).toLowerCase()) ? 'حذف نشانک' : 'ذخیره نشانک'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function splitWords(text: string): string[] {
  return text.split(/(\s+|[.,!?;:])/).filter((t) => t.length > 0);
}

