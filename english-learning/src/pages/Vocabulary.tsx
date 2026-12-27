import { useMemo, useState } from 'react';
import { WORDS } from '../data/vocab';
import { BOX_DAYS, useApp } from '../lib/store';
import { speak } from '../lib/speech';
import type { Card } from '../types';

type Rating = 'again' | 'hard' | 'good' | 'easy';

const RATINGS: { id: Rating; label: string; cls: string }[] = [
  { id: 'again', label: 'دوباره', cls: 'r-again' },
  { id: 'hard', label: 'سخت', cls: 'r-hard' },
  { id: 'good', label: 'خوب', cls: 'r-good' },
  { id: 'easy', label: 'عالی', cls: 'r-easy' },
];

export function Vocabulary() {
  const { state, rateCard } = useApp();
  const [tab, setTab] = useState<'leitner' | 'dictionary'>('leitner');
  const cards = Object.values(state.cards);
  const now = Date.now();
  const dueCards = cards.filter((c) => new Date(c.due).getTime() <= now);

  const [queue, setQueue] = useState<Card[] | null>(null);
  const [revealed, setRevealed] = useState(false);

  const startReview = () => {
    setQueue(dueCards);
    setRevealed(false);
  };

  const rate = (rating: Rating) => {
    if (!queue || queue.length === 0) return;
    rateCard(queue[0].id, rating);
    setQueue(queue.slice(1));
    setRevealed(false);
  };

  return (
    <div className="page">
      <header className="page-head">
        <h1>جعبهٔ لاینر و واژه‌نامه</h1>
        <p className="muted">مرور فاصله‌دار ۵ جعبه‌ای برای ماندگاری بهتر واژه‌ها.</p>
      </header>

      <div className="tabs">
        <button className={tab === 'leitner' ? 'active' : ''} onClick={() => setTab('leitner')}>
          جعبهٔ لاینر
        </button>
        <button className={tab === 'dictionary' ? 'active' : ''} onClick={() => setTab('dictionary')}>
          واژه‌نامه
        </button>
      </div>

      {tab === 'leitner' && queue === null && (
        <LeitnerHome cards={cards} dueCount={dueCards.length} onStart={startReview} />
      )}

      {tab === 'leitner' && queue !== null && queue.length === 0 && (
        <div className="card summary">
          <div className="summary-emoji">✅</div>
          <h2>مرور امروز تمام شد!</h2>
          <p className="muted">کارت‌ها برای روزهای بعد زمان‌بندی شدند.</p>
          <button className="btn primary" onClick={() => setQueue(null)}>
            بازگشت به جعبه‌ها
          </button>
        </div>
      )}

      {tab === 'leitner' && queue !== null && queue.length > 0 && (
        <ReviewSession
          card={queue[0]}
          remaining={queue.length}
          revealed={revealed}
          onReveal={() => setRevealed(true)}
          onRate={rate}
          onExit={() => setQueue(null)}
          speechRate={state.settings.speechRate}
        />
      )}

      {tab === 'dictionary' && <Dictionary />}
    </div>
  );
}

function LeitnerHome({ cards, dueCount, onStart }: { cards: Card[]; dueCount: number; onStart: () => void }) {
  return (
    <>
      <div className="card queue-card">
        <div>
          <h2>صف مرور امروز</h2>
          <p className="muted">{dueCount} کارت آمادهٔ مرور است.</p>
        </div>
        <button className="btn primary" disabled={dueCount === 0} onClick={onStart}>
          شروع مرور ({dueCount})
        </button>
      </div>

      <div className="boxes-grid">
        {[1, 2, 3, 4, 5].map((box) => {
          const inBox = cards.filter((c) => c.box === box);
          return (
            <div key={box} className="card box-card">
              <div className="box-head">
                <strong>جعبهٔ {box}</strong>
                <span className="pill small">{inBox.length} کارت</span>
              </div>
              <small className="muted">{box === 1 ? 'مرور روزانه' : `مرور هر ${BOX_DAYS[box]} روز`}</small>
              <div className="box-words ltr">
                {inBox.slice(0, 4).map((c) => (
                  <span key={c.id} className="chip small-chip">
                    {c.word}
                  </span>
                ))}
                {inBox.length > 4 && <span className="muted">+{inBox.length - 4}</span>}
              </div>
            </div>
          );
        })}
      </div>

      {cards.length === 0 && (
        <div className="card empty">
          <p className="muted">
            هنوز کارتی نداری. از بخش «داستان‌ها» روی کلمه‌ها بزن و «افزودن به لاینر» را انتخاب کن، یا از واژه‌نامه کارت اضافه کن.
          </p>
        </div>
      )}
    </>
  );
}

function ReviewSession({
  card,
  remaining,
  revealed,
  onReveal,
  onRate,
  onExit,
  speechRate,
}: {
  card: Card;
  remaining: number;
  revealed: boolean;
  onReveal: () => void;
  onRate: (r: Rating) => void;
  onExit: () => void;
  speechRate: number;
}) {
  return (
    <div className="card review-card">
      <div className="row between">
        <span className="pill small">جعبهٔ {card.box} · {remaining} کارت باقی‌مانده</span>
        <button className="btn ghost small" onClick={onExit}>
          بستن
        </button>
      </div>
      <h2 className="ltr review-word">{card.word}</h2>
      {card.ipa && <p className="ltr ipa">{card.ipa}</p>}
      <button className="btn ghost" onClick={() => speak(card.word, speechRate)}>
        🔊 تلفظ
      </button>

      {!revealed ? (
        <button className="btn primary" onClick={onReveal}>
          نمایش معنی
        </button>
      ) : (
        <>
          <p className="fa-meaning">{card.fa}</p>
          {card.pos && <p className="pill small">{card.pos}</p>}
          {card.example && <p className="ltr example">“{card.example}”</p>}
          <div className="rating-row">
            {RATINGS.map((r) => (
              <button key={r.id} className={`btn ${r.cls}`} onClick={() => onRate(r.id)}>
                {r.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Dictionary() {
  const { state, addCard, rateCard, removeCard } = useApp();
  const [query, setQuery] = useState('');
  const [onlyBookmarks, setOnlyBookmarks] = useState(false);

  const entries = useMemo(() => {
    const personal = Object.values(state.cards)
      .filter((c) => !WORDS.some((w) => w.word.toLowerCase() === c.word.toLowerCase()))
      .map((c) => ({ word: c.word, fa: c.fa, ipa: c.ipa ?? '', pos: c.pos ?? '', example: c.example ?? '' }));
    const list = [...WORDS.map((w) => ({ word: w.word, fa: w.fa, ipa: w.ipa, pos: w.pos, example: w.example })), ...personal];
    const q = query.trim().toLowerCase();
    return list.filter((e) => {
      if (onlyBookmarks && !state.bookmarks.includes(e.word.toLowerCase())) return false;
      if (!q) return true;
      return e.word.toLowerCase().includes(q) || e.fa.includes(q);
    });
  }, [query, onlyBookmarks, state.cards, state.bookmarks]);

  return (
    <div className="dictionary">
      <div className="dict-tools">
        <input
          className="text-input"
          placeholder="جستجوی انگلیسی یا فارسی…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <button className={`btn ghost ${onlyBookmarks ? 'active' : ''}`} onClick={() => setOnlyBookmarks((v) => !v)}>
          🔖 نشانک‌ها ({state.bookmarks.length})
        </button>
      </div>

      <div className="word-list">
        {entries.map((e) => {
          const id = e.word.toLowerCase();
          const card = state.cards[id];
          return (
            <div key={id} className="card word-row">
              <div className="word-main">
                <div className="row gap center wrap">
                  <strong className="ltr word-title">{e.word}</strong>
                  {e.ipa && <span className="ltr ipa">{e.ipa}</span>}
                  {card && <span className="pill small">جعبهٔ {card.box}</span>}
                </div>
                <p className="fa-meaning small">{e.fa}</p>
                {e.pos && <small className="muted">{e.pos}</small>}
                {e.example && <p className="ltr example small">“{e.example}”</p>}
              </div>
              <div className="word-actions">
                <button className="icon-btn" title="تلفظ" onClick={() => speak(e.word, state.settings.speechRate)}>
                  🔊
                </button>
                {!card ? (
                  <button
                    className="btn ghost small"
                    onClick={() => addCard({ id, word: e.word, fa: e.fa, ipa: e.ipa, pos: e.pos, example: e.example })}
                  >
                    ＋ لاینر
                  </button>
                ) : (
                  <div className="rate-mini">
                    {RATINGS.map((r) => (
                      <button key={r.id} className={`chip tiny ${r.cls}`} onClick={() => rateCard(id, r.id)}>
                        {r.label}
                      </button>
                    ))}
                    <button className="chip tiny danger" onClick={() => removeCard(id)}>
                      حذف
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {entries.length === 0 && (
          <div className="card empty">
            <p className="muted">واژه‌ای پیدا نشد.</p>
          </div>
        )}
      </div>
    </div>
  );
}
