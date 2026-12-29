import { useEffect, useMemo, useState } from 'react';
import { findLesson } from '../data/curriculum';
import { useApp } from '../lib/store';
import { speak, stopSpeaking } from '../lib/speech';

type Section = 'menu' | 'vocab' | 'dialogue' | 'grammar';

const AVATAR_COLORS = ['#5b6fd6', '#e08a3c', '#16a34a', '#c2418f', '#0e9aa7', '#7c3aed'];

function avatarColor(name: string): string {
  let sum = 0;
  for (let i = 0; i < name.length; i++) sum += name.charCodeAt(i);
  return AVATAR_COLORS[sum % AVATAR_COLORS.length];
}

function initials(name: string): string {
  return name.trim().charAt(0).toUpperCase();
}

export function LessonRunner({ lessonId, onClose }: { lessonId: string; onClose: () => void }) {
  const lesson = useMemo(() => findLesson(lessonId), [lessonId]);
  const { state, completeLesson, addCard } = useApp();
  const [section, setSection] = useState<Section>('menu');
  const [wordIndex, setWordIndex] = useState(0);
  const [listOpen, setListOpen] = useState(false);
  const [showFa, setShowFa] = useState(true);
  const [finished, setFinished] = useState(false);
  const [saved, setSaved] = useState<string[]>([]);

  useEffect(() => {
    return () => stopSpeaking();
  }, []);

  useEffect(() => {
    setWordIndex(0);
    setListOpen(false);
    setFinished(false);
    setSection('menu');
  }, [lessonId]);

  if (!lesson) {
    return (
      <div className="page">
        <p>درس پیدا نشد.</p>
        <button className="btn" onClick={onClose}>
          بازگشت
        </button>
      </div>
    );
  }

  const word = lesson.words[wordIndex];
  const rate = state.settings.speechRate;
  const isSaved = word ? saved.includes(word.word) : false;

  const saveWord = () => {
    if (!word) return;
    addCard({
      id: `${lesson.id}:${word.word.toLowerCase()}`,
      word: word.word,
      fa: word.fa,
      example: `${word.example} — ${word.exampleFa}`,
    });
    setSaved((s) => (s.includes(word.word) ? s : [...s, word.word]));
  };

  const finish = () => {
    completeLesson(lesson.id, 100, 30);
    setFinished(true);
  };

  const header = (
    <header className="lesson-head">
      <button className="icon-btn" onClick={() => (section === 'menu' ? onClose() : setSection('menu'))} aria-label="بازگشت">
        ←
      </button>
      <div>
        <strong className="ltr">
          Lesson {lesson.number} | {lesson.level}
        </strong>
        <small className="muted">{lesson.titleFa}</small>
      </div>
      <span className="pill small">{lesson.level}</span>
    </header>
  );

  if (finished) {
    return (
      <div className="runner">
        <div className="summary card">
          <div className="summary-emoji">🎉</div>
          <h1>درس تمام شد!</h1>
          <p className="muted ltr">{lesson.title}</p>
          <div className="summary-grid">
            <div>
              <span>واژه‌ها</span>
              <strong>{lesson.words.length}</strong>
            </div>
            <div>
              <span>مکالمه</span>
              <strong>{lesson.dialogue.lines.length} خط</strong>
            </div>
            <div>
              <span>XP</span>
              <strong>+30</strong>
            </div>
          </div>
          <button className="btn primary" onClick={onClose}>
            بازگشت به درس‌ها
          </button>
        </div>
      </div>
    );
  }

  if (section === 'menu') {
    return (
      <div className="runner">
        {header}
        <div className="lesson-hero">
          <small className="ltr">{lesson.title}</small>
          <h1>{lesson.titleFa}</h1>
          <p className="muted">سه بخش این درس را به ترتیب بخوان. همه‌چیز توضیح داده شده است.</p>
        </div>

        <div className="section-cards">
          <button className="section-card vocab" onClick={() => setSection('vocab')}>
            <span className="section-icon">Aa</span>
            <span>
              <strong>Vocabulary</strong>
              <small>واژگان</small>
            </span>
            <span className="section-meta">{lesson.words.length} واژه · ۵′</span>
          </button>
          <button className="section-card talk" onClick={() => setSection('dialogue')}>
            <span className="section-icon">💬</span>
            <span>
              <strong>Conversation</strong>
              <small>مکالمه</small>
            </span>
            <span className="section-meta">{lesson.dialogue.lines.length} خط · ۳′</span>
          </button>
          <button className="section-card grammar" onClick={() => setSection('grammar')}>
            <span className="section-icon">✍️</span>
            <span>
              <strong>Grammar</strong>
              <small>گرامر</small>
            </span>
            <span className="section-meta">{lesson.grammar.titleFa}</span>
          </button>
        </div>

        <button className="btn primary wide" onClick={finish}>
          پایان درس و ثبت پیشرفت
        </button>
      </div>
    );
  }

  if (section === 'vocab') {
    if (!word) return null;
    return (
      <div className="runner">
        {header}
        <div className="vocab-topbar">
          <small className="muted">
            واژه {wordIndex + 1} از {lesson.words.length}
          </small>
          <button className="btn ghost small" onClick={() => setListOpen((v) => !v)}>
            {listOpen ? 'بستن فهرست' : 'نمای واژگان'}
          </button>
        </div>
        <div className="bar">
          <span style={{ width: `${((wordIndex + 1) / lesson.words.length) * 100}%` }} />
        </div>

        {listOpen && (
          <div className="vocab-list">
            {lesson.words.map((w, i) => (
              <button
                key={w.word}
                className={`vocab-chip ltr ${i === wordIndex ? 'active' : ''}`}
                onClick={() => {
                  setWordIndex(i);
                  setListOpen(false);
                }}
              >
                {w.word}
              </button>
            ))}
          </div>
        )}

        {!listOpen && (
          <div className="vocab-card card">
            <div className="vocab-word-row">
              <h1 className="ltr vocab-word">{word.word}</h1>
              <button className="icon-btn sound" onClick={() => speak(word.word, rate)} aria-label="پخش تلفظ">
                🔊
              </button>
            </div>

            <p className="vocab-fa">{word.fa}</p>

            <div className="example-box">
              <div className="example-head">
                <button className="icon-btn small-btn" onClick={() => speak(word.example, rate)} aria-label="پخش جمله">
                  🔊
                </button>
                <p className="ltr example-en">{word.example}</p>
              </div>
              <p className="example-fa">{word.exampleFa}</p>
            </div>

            <div className="syn-ant">
              {word.synonym && (
                <div className="syn-ant-row">
                  <span className="syn-ant-label">مترادف</span>
                  <span className="ltr syn-ant-en">{word.synonym.en}</span>
                  <span className="syn-ant-fa">= {word.synonym.fa}</span>
                </div>
              )}
              {word.antonym && (
                <div className="syn-ant-row">
                  <span className="syn-ant-label">متضاد</span>
                  <span className="ltr syn-ant-en">{word.antonym.en}</span>
                  <span className="syn-ant-fa">= {word.antonym.fa}</span>
                </div>
              )}
            </div>

            <button className="btn ghost small wide" onClick={saveWord} disabled={isSaved}>
              {isSaved ? '✓ در جعبهٔ مرور ذخیره شد' : '＋ افزودن به جعبهٔ مرور'}
            </button>
          </div>
        )}

        <div className="vocab-actions">
          <button className="btn ghost" disabled={wordIndex === 0} onClick={() => setWordIndex((i) => Math.max(0, i - 1))}>
            قبلی
          </button>
          {wordIndex + 1 < lesson.words.length ? (
            <button className="btn primary" onClick={() => setWordIndex((i) => Math.min(lesson.words.length - 1, i + 1))}>
              واژهٔ بعدی
            </button>
          ) : (
            <button className="btn primary" onClick={() => setSection('dialogue')}>
              برو به مکالمه
            </button>
          )}
        </div>
      </div>
    );
  }

  if (section === 'dialogue') {
    return (
      <div className="runner">
        {header}
        <div className="dialogue-head">
          <h2 className="ltr">{lesson.dialogue.title}</h2>
          <p className="muted">{lesson.dialogue.titleFa}</p>
          <button className="btn ghost small" onClick={() => setShowFa((v) => !v)}>
            {showFa ? 'پنهان کردن ترجمه' : 'نمایش ترجمه'}
          </button>
        </div>

        <div className="dialogue">
          {lesson.dialogue.lines.map((line, i) => (
            <div key={i} className="dlg-line">
              <span className="avatar" style={{ background: avatarColor(line.speaker) }}>
                {initials(line.speaker)}
              </span>
              <div className="dlg-bubble">
                <div className="dlg-name">{line.speaker}</div>
                <div className="dlg-en-row">
                  <p className="ltr dlg-en">{line.en}</p>
                  <button className="icon-btn small-btn" onClick={() => speak(line.en, rate)} aria-label="پخش جمله">
                    🔊
                  </button>
                </div>
                {showFa && <p className="dlg-fa">{line.fa}</p>}
              </div>
            </div>
          ))}
        </div>

        <button className="btn primary wide" onClick={() => setSection('grammar')}>
          برو به گرامر
        </button>
      </div>
    );
  }

  return (
    <div className="runner">
      {header}
      <div className="grammar-head">
        <h2 className="ltr">{lesson.grammar.title}</h2>
        <p className="muted">{lesson.grammar.titleFa}</p>
      </div>

      <div className="grammar-points card">
        {lesson.grammar.points.map((p, i) => (
          <p key={i} className="grammar-point">
            • {p}
          </p>
        ))}
      </div>

      <div className="grammar-examples">
        {lesson.grammar.examples.map((ex, i) => (
          <div key={i} className="grammar-example card">
            {ex.tag && <span className="pill tiny">{ex.tag}</span>}
            <div className="dlg-en-row">
              <p className="ltr example-en">{ex.en}</p>
              <button className="icon-btn small-btn" onClick={() => speak(ex.en, rate)} aria-label="پخش جمله">
                🔊
              </button>
            </div>
            <p className="example-fa">{ex.fa}</p>
          </div>
        ))}
      </div>

      {lesson.grammar.tip && <div className="tip-box">💡 {lesson.grammar.tip}</div>}

      <button className="btn primary wide" onClick={finish}>
        پایان درس و ثبت پیشرفت
      </button>
    </div>
  );
}
