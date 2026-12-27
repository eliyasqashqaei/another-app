import { useMemo, useState } from 'react';
import { PLACEMENT_QUESTIONS, QUIZ_CATEGORIES, QUIZ_QUESTIONS, estimateLevel } from '../data/quiz';
import { useApp } from '../lib/store';
import type { Level, QuizQuestion } from '../types';

const TOTAL_WEIGHT = PLACEMENT_QUESTIONS.reduce((sum, q) => sum + q.weight, 0);

export function Practice() {
  const [tab, setTab] = useState<'placement' | 'quiz'>('placement');
  return (
    <div className="page">
      <header className="page-head">
        <h1>تمرین و سنجش</h1>
        <p className="muted">آزمون تعیین سطح ۱۵ سوالی و کوییز تمرینی با فیلتر دسته‌بندی.</p>
      </header>
      <div className="tabs">
        <button className={tab === 'placement' ? 'active' : ''} onClick={() => setTab('placement')}>
          تعیین سطح
        </button>
        <button className={tab === 'quiz' ? 'active' : ''} onClick={() => setTab('quiz')}>
          کوییز تمرینی
        </button>
      </div>
      {tab === 'placement' ? <PlacementTest /> : <QuizArena />}
    </div>
  );
}

function PlacementTest() {
  const { state, savePlacement } = useApp();
  const [started, setStarted] = useState(false);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [answered, setAnswered] = useState<Record<string, boolean>>({});
  const [done, setDone] = useState<{ level: Level; correct: number } | null>(null);

  const reset = () => {
    setStarted(true);
    setI(0);
    setPicked(null);
    setAnswered({});
    setDone(null);
  };

  if (!started) {
    return (
      <div className="card">
        <h2>سطحت را پیدا کن</h2>
        <p className="muted">
          ۱۵ سوال از A1 تا C1. نتیجه فقط روی همین دستگاه ذخیره می‌شود و هیچ حسابی لازم نیست.
        </p>
        {state.placement && (
          <p className="pill">
            نتیجهٔ قبلی: سطح {state.placement.level} — {state.placement.correct} از {state.placement.total}
          </p>
        )}
        <button className="btn primary" onClick={reset}>
          شروع آزمون
        </button>
      </div>
    );
  }

  if (done) {
    return (
      <div className="card summary">
        <div className="summary-emoji">🎯</div>
        <h2>سطح تخمینی تو: {done.level}</h2>
        <p className="muted">
          {done.correct} پاسخ درست از {PLACEMENT_QUESTIONS.length} سوال. سطح در داشبورد ذخیره شد.
        </p>
        <div className="row gap">
          <button className="btn primary" onClick={reset}>
            آزمون دوباره
          </button>
        </div>
      </div>
    );
  }

  const q = PLACEMENT_QUESTIONS[i];
  const finish = (correctMap: Record<string, boolean>) => {
    let weighted = 0;
    let correctCount = 0;
    PLACEMENT_QUESTIONS.forEach((item) => {
      if (correctMap[item.id]) {
        weighted += item.weight;
        correctCount += 1;
      }
    });
    const level = estimateLevel(weighted, TOTAL_WEIGHT);
    savePlacement(level, correctCount, PLACEMENT_QUESTIONS.length);
    setDone({ level, correct: correctCount });
  };

  const submit = () => {
    if (picked === null) return;
    const nextMap = { ...answered, [q.id]: picked === q.answer };
    setAnswered(nextMap);
    setTimeout(() => {
      if (i + 1 >= PLACEMENT_QUESTIONS.length) finish(nextMap);
      else {
        setI(i + 1);
        setPicked(null);
      }
    }, 350);
  };

  return (
    <div className="card">
      <div className="bar">
        <span style={{ width: `${((i + 1) / PLACEMENT_QUESTIONS.length) * 100}%` }} />
      </div>
      <div className="q-meta">
        <span>سوال {i + 1} از {PLACEMENT_QUESTIONS.length}</span>
        <span className="pill small">{q.level}</span>
      </div>
      <h2 className="prompt ltr">{q.q}</h2>
      <div className="options">
        {q.options.map((opt, idx) => (
          <button
            key={opt}
            className={`option ${picked === idx ? 'picked' : ''}`}
            onClick={() => setPicked(idx)}
          >
            <span className="ltr">{opt}</span>
          </button>
        ))}
      </div>
      <button className="btn primary" disabled={picked === null} onClick={submit}>
        پاسخ و ادامه
      </button>
    </div>
  );
}

function QuizArena() {
  const { state, logQuiz, addXp } = useApp();
  const [category, setCategory] = useState<string>('grammar');
  const [questions, setQuestions] = useState<QuizQuestion[] | null>(null);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [correct, setCorrect] = useState(0);
  const [done, setDone] = useState(false);

  const accuracy = useMemo(() => {
    const totals = state.quizLog.reduce((acc, q) => ({ c: acc.c + q.correct, t: acc.t + q.total }), { c: 0, t: 0 });
    return totals.t ? Math.round((totals.c / totals.t) * 100) : 0;
  }, [state.quizLog]);

  const start = () => {
    const pool = QUIZ_QUESTIONS.filter((q) => q.category === category);
    const shuffled = [...pool].sort(() => Math.random() - 0.5).slice(0, 5);
    setQuestions(shuffled);
    setI(0);
    setPicked(null);
    setCorrect(0);
    setDone(false);
  };

  if (!questions) {
    return (
      <div className="card">
        <h2>کوییز تمرینی</h2>
        <p className="muted">یک دسته را انتخاب کن. ۵ سوال تصادفی می‌گیری.</p>
        <div className="chips">
          {QUIZ_CATEGORIES.map((c) => (
            <button
              key={c.id}
              className={`chip ${category === c.id ? 'selected' : ''}`}
              onClick={() => setCategory(c.id)}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="row between">
          <button className="btn primary" onClick={start}>
            شروع کوییز
          </button>
          <span className="muted">دقت کلی تو: {accuracy}%</span>
        </div>
        {state.quizLog.length > 0 && (
          <div className="history">
            <h3>آخرین کوییزها</h3>
            <ul>
              {[...state.quizLog].reverse().slice(0, 5).map((q) => (
                <li key={q.at}>
                  {q.category} — {q.correct}/{q.total} ({new Date(q.at).toLocaleDateString('fa-IR')})
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    );
  }

  if (done) {
    const pct = Math.round((correct / questions.length) * 100);
    return (
      <div className="card summary">
        <div className="summary-emoji">{pct >= 80 ? '🏆' : '📈'}</div>
        <h2>نتیجه: {pct}% دقت</h2>
        <p className="muted">
          {correct} پاسخ درست از {questions.length}
        </p>
        <div className="row gap">
          <button className="btn primary" onClick={start}>
            کوییز جدید
          </button>
          <button className="btn ghost" onClick={() => setQuestions(null)}>
            تغییر دسته
          </button>
        </div>
      </div>
    );
  }

  const q = questions[i];
  const submit = () => {
    if (picked === null) return;
    const isRight = picked === q.answer;
    if (isRight) setCorrect((c) => c + 1);
    addXp(isRight ? 5 : 0);
    if (i + 1 >= questions.length) {
      const finalCorrect = correct + (isRight ? 1 : 0);
      logQuiz(category, finalCorrect, questions.length);
      setDone(true);
    } else {
      setI(i + 1);
      setPicked(null);
    }
  };

  return (
    <div className="card">
      <div className="bar">
        <span style={{ width: `${((i + 1) / questions.length) * 100}%` }} />
      </div>
      <div className="q-meta">
        <span>سوال {i + 1} از {questions.length}</span>
        <span className="pill small">{q.level}</span>
      </div>
      <h2 className="prompt ltr">{q.q}</h2>
      <div className="options">
        {q.options.map((opt, idx) => (
          <button key={opt} className={`option ${picked === idx ? 'picked' : ''}`} onClick={() => setPicked(idx)}>
            <span className="ltr">{opt}</span>
          </button>
        ))}
      </div>
      <button className="btn primary" disabled={picked === null} onClick={submit}>
        ثبت پاسخ
      </button>
    </div>
  );
}
