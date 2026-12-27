import { useMemo, useState } from 'react';
import { ALL_LESSONS } from '../data/lessons';
import { useApp } from '../lib/store';
import { normalizeAnswer, speak } from '../lib/speech';
import type { Step } from '../types';

const KIND_LABEL: Record<string, string> = {
  grammar: 'گرامر',
  vocab: 'واژگان',
  listening: 'شنیدار',
  reading: 'درک مطلب',
};

export function LessonRunner({ lessonId, onClose }: { lessonId: string; onClose: () => void }) {
  const lesson = useMemo(() => ALL_LESSONS.find((l) => l.id === lessonId), [lessonId]);
  const { state, completeLesson, addXp } = useApp();

  const [idx, setIdx] = useState(0);
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<number | null>(null);
  const [wordsPool, setWordsPool] = useState<string[]>(() => (lesson?.steps[0]?.kind === 'order' ? shuffle(lesson.steps[0].words) : []));
  const [built, setBuilt] = useState<string[]>([]);
  const [status, setStatus] = useState<'idle' | 'correct' | 'wrong'>('idle');
  const [combo, setCombo] = useState(0);
  const [earned, setEarned] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [finished, setFinished] = useState(false);

  if (!lesson) {
    return (
      <div className="page">
        <p>درس پیدا نشد.</p>
        <button className="btn" onClick={onClose}>بازگشت</button>
      </div>
    );
  }

  const step = lesson.steps[idx];
  const progress = finished ? 100 : (idx / lesson.steps.length) * 100;
  const multiplier = Math.min(3, 1 + Math.max(0, combo - 1) * 0.5);

  const resetStep = (nextStep?: Step) => {
    setText('');
    setPicked(null);
    setStatus('idle');
    setBuilt([]);
    setWordsPool(nextStep?.kind === 'order' ? shuffle(nextStep.words) : []);
  };

  const updateCorrect = () => {
    const nextCombo = combo + 1;
    const points = Math.round(10 * Math.min(3, 1 + Math.max(0, nextCombo - 1) * 0.5));
    setCombo(nextCombo);
    setCorrectCount((c) => c + 1);
    setEarned((e) => e + points);
    setStatus('correct');
  };

  const checkMcq = () => {
    if (picked === null || step.kind !== 'mcq') return;
    if (picked === step.answer) updateCorrect();
    else {
      setStatus('wrong');
      setCombo(0);
    }
  };

  const checkTyped = () => {
    const expected = step.kind === 'blank' || step.kind === 'dictation' ? step.answer : '';
    if (normalizeAnswer(text) === normalizeAnswer(expected)) updateCorrect();
    else {
      setStatus('wrong');
      setCombo(0);
    }
  };

  const checkOrder = () => {
    if (step.kind !== 'order') return;
    if (normalizeAnswer(built.join(' ')) === normalizeAnswer(step.answer)) updateCorrect();
    else {
      setStatus('wrong');
      setCombo(0);
    }
  };

  const next = () => {
    if (idx + 1 >= lesson.steps.length) {
      const accuracy = (correctCount / lesson.steps.length) * 100;
      completeLesson(lesson.id, accuracy, earned + (accuracy === 100 ? 10 : 0));
      setFinished(true);
      return;
    }
    const nextStep = lesson.steps[idx + 1];
    setIdx(idx + 1);
    resetStep(nextStep);
  };

  if (finished) {
    const accuracy = Math.round((correctCount / lesson.steps.length) * 100);
    return (
      <div className="runner">
        <div className="summary card">
          <div className="summary-emoji">{accuracy >= 80 ? '🎉' : '💪'}</div>
          <h1>درس تمام شد!</h1>
          <p className="muted">{lesson.title}</p>
          <div className="summary-grid">
            <div>
              <span>دقت</span>
              <strong>{accuracy}%</strong>
            </div>
            <div>
              <span>پاسخ درست</span>
              <strong>
                {correctCount}/{lesson.steps.length}
              </strong>
            </div>
            <div>
              <span>XP کسب‌شده</span>
              <strong>+{earned + (accuracy === 100 ? 10 : 0)}</strong>
            </div>
          </div>
          <div className="row gap">
            <button className="btn primary" onClick={onClose}>بازگشت به مسیر</button>
            <button
              className="btn ghost"
              onClick={() => {
                setIdx(0);
                setFinished(false);
                setEarned(0);
                setCorrectCount(0);
                setCombo(0);
                resetStep(lesson.steps[0]);
              }}
            >
              تکرار درس
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="runner">
      <header className="runner-head">
        <button className="icon-btn" onClick={onClose} title="بستن">✕</button>
        <div className="runner-title">
          <strong>{lesson.title}</strong>
          <small>{KIND_LABEL[lesson.kind]} · مرحله {idx + 1} از {lesson.steps.length}</small>
        </div>
        <div className={`combo ${combo > 1 ? 'on' : ''}`}>🔥 ×{multiplier.toFixed(1)}</div>
      </header>

      <div className="bar runner-bar">
        <span style={{ width: `${progress}%` }} />
      </div>

      <div className="runner-body card">
        <div className="step-kind">
          {step.kind === 'mcq' && 'گزینهٔ درست را انتخاب کن'}
          {step.kind === 'blank' && 'جای خالی را پر کن'}
          {step.kind === 'order' && 'جمله را مرتب کن'}
          {step.kind === 'dictation' && 'جمله را بشنو و بنویس'}
        </div>

        {step.kind === 'mcq' && (
          <>
            <h2 className="prompt ltr">{step.q}</h2>
            <div className="options">
              {step.options.map((opt, i) => (
                <button
                  key={opt}
                  className={`option ${picked === i ? 'picked' : ''} ${
                    status !== 'idle' && i === step.answer ? 'right' : ''
                  } ${status === 'wrong' && picked === i ? 'bad' : ''}`}
                  disabled={status !== 'idle'}
                  onClick={() => setPicked(i)}
                >
                  <span className="ltr">{opt}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {step.kind === 'blank' && (
          <>
            <h2 className="prompt ltr fill-line">
              <span>{step.before}</span>
              <input
                className="inline-input ltr"
                value={text}
                disabled={status !== 'idle'}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && status === 'idle' && text.trim() && checkTyped()}
                placeholder="…"
                autoFocus
              />
              <span>{step.after}</span>
            </h2>
            <p className="hint">راهنما: {step.hint}</p>
          </>
        )}

        {step.kind === 'order' && (
          <>
            <div className="built-area ltr">
              {built.length === 0 && <span className="placeholder">کلمات را به ترتیب انتخاب کن…</span>}
              {built.map((w, i) => (
                <button
                  key={`${w}-${i}`}
                  className="chip"
                  disabled={status !== 'idle'}
                  onClick={() => {
                    setBuilt(built.filter((_, j) => j !== i));
                    setWordsPool([...wordsPool, w]);
                  }}
                >
                  {w}
                </button>
              ))}
            </div>
            <div className="pool ltr">
              {wordsPool.map((w, i) => (
                <button
                  key={`${w}-${i}`}
                  className="chip ghost"
                  disabled={status !== 'idle'}
                  onClick={() => {
                    setBuilt([...built, w]);
                    setWordsPool(wordsPool.filter((_, j) => j !== i));
                  }}
                >
                  {w}
                </button>
              ))}
            </div>
          </>
        )}

        {step.kind === 'dictation' && (
          <>
            <div className="audio-row">
              <button className="btn primary" onClick={() => speak(step.audio, state.settings.speechRate)}>
                🔊 پخش صدا
              </button>
              <button
                className="btn ghost"
                onClick={() => speak(step.audio, Math.max(0.5, state.settings.speechRate - 0.2))}
              >
                🐢 آهسته
              </button>
            </div>
            <input
              className="text-input ltr"
              value={text}
              disabled={status !== 'idle'}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && status === 'idle' && text.trim() && checkTyped()}
              placeholder="Type what you hear…"
              autoFocus
            />
          </>
        )}

        {status !== 'idle' && (
          <div className={`feedback ${status}`}>
            <strong>{status === 'correct' ? 'درست بود! ✅' : 'درست نبود ❌'}</strong>
            <p>{step.explain}</p>
            {status === 'wrong' && (
              <p className="ltr answer-line">
                پاسخ درست: <b>{step.kind === 'mcq' ? step.options[step.answer] : step.kind === 'blank' ? `${step.before}${step.answer}${step.after}` : step.answer}</b>
              </p>
            )}
          </div>
        )}

        <div className="runner-actions">
          {status === 'idle' && step.kind === 'mcq' && (
            <button className="btn primary" disabled={picked === null} onClick={checkMcq}>
              بررسی پاسخ
            </button>
          )}
          {status === 'idle' && (step.kind === 'blank' || step.kind === 'dictation') && (
            <button className="btn primary" disabled={!text.trim()} onClick={checkTyped}>
              بررسی پاسخ
            </button>
          )}
          {status === 'idle' && step.kind === 'order' && (
            <button className="btn primary" disabled={wordsPool.length > 0 || built.length === 0} onClick={checkOrder}>
              بررسی پاسخ
            </button>
          )}
          {status !== 'idle' && (
            <button className="btn primary" onClick={next}>
              {idx + 1 >= lesson.steps.length ? 'پایان درس' : 'مرحلهٔ بعد'}
            </button>
          )}
        </div>
      </div>
      <button className="skip-link" onClick={() => { addXp(0); next(); }}>
        رد کردن این مرحله
      </button>
    </div>
  );
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
