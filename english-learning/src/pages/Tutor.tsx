import { useState } from 'react';
import { useApp } from '../lib/store';

interface Msg {
  role: 'user' | 'assistant';
  text: string;
}

const PROMPTS = [
  'تفاوت حال کامل و گذشتهٔ ساده چیست؟',
  'تفاوت this و that را ساده توضیح بده.',
  'این جمله را طبیعی‌تر بنویس: I very like this movie.',
  'شرطی نوع دوم را با مثال توضیح بده.',
  'کِی از a و کِی از the استفاده کنم؟',
  'چطور سریع‌تر لغت یاد بگیرم؟',
];

export function Tutor() {
  const { state, updateSettings } = useApp();
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Msg[]>([
    {
      role: 'assistant',
      text: 'سلام! من دستیار یادگیری تو هستم. سوال گرامری یا جمله‌ای بفرست. بدون کلید API هم با پاسخ‌های آماده کمک می‌کنم.',
    },
  ]);
  const [loading, setLoading] = useState(false);
  const [showKey, setShowKey] = useState(false);

  const send = async (text: string) => {
    const question = text.trim();
    if (!question || loading) return;
    setInput('');
    setMessages((m) => [...m, { role: 'user', text: question }]);
    setLoading(true);

    if (state.settings.apiKey) {
      try {
        const res = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${state.settings.apiKey}`,
          },
          body: JSON.stringify({
            model: state.settings.apiModel || 'gpt-4o-mini',
            messages: [
              {
                role: 'system',
                content:
                  'You are a helpful English tutor for Persian speakers. Answer in Persian, explain English examples in English, be brief and clear.',
              },
              ...messages.map((m) => ({ role: m.role, content: m.text })),
              { role: 'user', content: question },
            ],
            temperature: 0.4,
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
        const answer = data.choices?.[0]?.message?.content?.trim();
        if (!answer) throw new Error('empty');
        setMessages((m) => [...m, { role: 'assistant', text: answer }]);
        setLoading(false);
        return;
      } catch {
        setMessages((m) => [
          ...m,
          { role: 'assistant', text: 'اتصال به سرویس هوش مصنوعی ممکن نشد. پاسخ آفلاین را می‌بینی:' },
        ]);
      }
    }

    const offline = offlineAnswer(question);
    setMessages((m) => [...m, { role: 'assistant', text: offline }]);
    setLoading(false);
  };

  return (
    <div className="page tutor-page">
      <header className="page-head">
        <h1>دستیار هوشمند</h1>
        <p className="muted">کمک گرامر و بازنویسی جمله. کلید API اختیاری است و فقط روی این دستگاه ذخیره می‌شود.</p>
      </header>

      <div className="card ai-status">
        <div className="row between wrap">
          <span>
            {state.settings.apiKey ? '🟢 حالت آنلاین فعال است' : '⚪ حالت آفلاین (بدون کلید API)'}
          </span>
          <button className="btn ghost small" onClick={() => setShowKey((v) => !v)}>
            {showKey ? 'بستن تنظیمات کلید' : 'تنظیم کلید API'}
          </button>
        </div>
        {showKey && (
          <div className="key-box">
            <input
              className="text-input"
              type="password"
              placeholder="API key (اختیاری)"
              value={state.settings.apiKey}
              onChange={(e) => updateSettings({ apiKey: e.target.value })}
            />
            <input
              className="text-input ltr"
              placeholder="مدل، مثلاً gpt-4o-mini"
              value={state.settings.apiModel}
              onChange={(e) => updateSettings({ apiModel: e.target.value })}
            />
            <small className="muted">
              کلید فقط در حافظهٔ محلی مرورگر می‌ماند و به جایی جز سرویس انتخابی فرستاده نمی‌شود.
            </small>
          </div>
        )}
      </div>

      <div className="chips">
        {PROMPTS.map((p) => (
          <button key={p} className="chip" onClick={() => send(p)}>
            {p}
          </button>
        ))}
      </div>

      <div className="chat card">
        {messages.map((m, i) => (
          <div key={i} className={`bubble ${m.role}`}>
            <div className="bubble-text">{m.text}</div>
          </div>
        ))}
        {loading && <div className="bubble assistant"><div className="bubble-text">در حال نوشتن…</div></div>}
      </div>

      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <input
          className="text-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="سوالت را بنویس…"
        />
        <button className="btn primary" type="submit" disabled={!input.trim() || loading}>
          ارسال
        </button>
      </form>
    </div>
  );
}

function offlineAnswer(q: string): string {
  const t = q.toLowerCase();
  const has = (...words: string[]) => words.some((w) => t.includes(w));

  if (has('حال کامل', 'present perfect', 'since', 'for')) {
    return [
      'حال کامل = have/has + قسمت سوم فعل.',
      'کاربرد: تجربه تا حالا، عملی که ادامه دارد، نتیجه‌ای که الان مهم است.',
      'Present Perfect: I have lived here for five years. (هنوز اینجا زندگی می‌کنم)',
      'Past Simple: I lived there for five years. (تمام شد)',
      'نکته: با yesterday, last week, in 2019 از حال کامل استفاده نکن.',
    ].join('\n');
  }
  if (has('شرطی', 'conditional', 'if ')) {
    return [
      'شرطی نوع اول: If + حال ساده، will + فعل ساده. (واقعی)',
      'شرطی نوع دوم: If + گذشتهٔ ساده، would + فعل ساده. (خیالی)',
      'مثال: If I had more time, I would read more.',
      'در جملهٔ رسمی با I از were استفاده کن: If I were you…',
    ].join('\n');
  }
  if (has('گذشته', 'past', 'ed')) {
    return [
      'گذشتهٔ ساده: فعل + ed برای باقاعده‌ها، شکل دوم برای بی‌قاعده‌ها.',
      'مثال: worked, went, saw.',
      'سؤال و منفی با did: Did you go? / I didn’t go.',
      'برای کار در جریان در گذشته: was/were + verb-ing.',
    ].join('\n');
  }
  if (has('the', 'a ', 'an ', 'حرف تعریف', 'article')) {
    return [
      'a/an برای یک چیز نامشخص و بار اول: a book.',
      'the برای چیز مشخص یا قبلاً گفته‌شده: the book on my desk.',
      'با اسم‌های غیرقابل‌شمارش و جمع کلی، معمولاً بدون حرف تعریف: Water is important.',
    ].join('\n');
  }
  if (has('this', 'that', 'these', 'those')) {
    return [
      'this/these برای چیز نزدیک، that/those برای چیز دور.',
      'this book (نزدیک، مفرد) — these books (نزدیک، جمع)',
      'that car (دور، مفرد) — those cars (دور، جمع)',
    ].join('\n');
  }
  if (has('طبیعی', 'natural', 'بهتر بنویس', 'rewrite', 'اصلاح')) {
    return [
      'بازنویسی پیشنهادی: “I really like this movie.”',
      'نکته: very با فعل نمی‌آید. برای فعل از really یا very much استفاده کن.',
      'الگوی مفید: I really enjoy + اسم / فعل-ing.',
      'اگر جملهٔ دقیق‌ات را بفرستی، ساختارش را جدا توضیح می‌دهم.',
    ].join('\n');
  }
  if (has('لغت', 'واژه', 'حفظ', 'vocabulary', 'کلمه')) {
    return [
      '۱) کلمه را در جمله یاد بگیر، نه تنها.',
      '۲) آن را به جعبهٔ لاینر اضافه کن و در روزهای ۱، ۲، ۴، ۷ و ۱۵ مرور کن.',
      '۳) تلفظ را بلند تکرار کن (دکمهٔ پخش صدا).',
      '۴) هر هفته ۱۵ کلمهٔ جدید کافی است.',
    ].join('\n');
  }
  if (has('ترجمه', 'translate', 'معنی')) {
    return [
      'بدون کلید API ترجمهٔ دقیق انجام نمی‌دهم، اما این کارها کمک می‌کند:',
      '۱) جمله را به بخش‌های کوچک بشکن: فاعل، فعل، مفعول.',
      '۲) زمان فعل را مشخص کن.',
      '۳) روی کلمه‌های داستان‌ها بزن تا معنی فارسی و نقش دستوری را ببینی.',
      'برای ترجمهٔ کامل، کلید API را در همین صفحه وارد کن (اختیاری).',
    ].join('\n');
  }
  if (has('سلام', 'hi', 'hello')) {
    return 'سلام! چه موضوعی را تمرین کنیم؟ گرامر، واژگان یا بازنویسی جمله؟';
  }
  return [
    'پاسخ آفلاین: برای این سوال، توضیح آماده‌ای ندارم.',
    'می‌توانم در این موضوع‌ها کمک کنم: زمان‌ها (حال کامل، گذشته)، شرطی‌ها، حرف تعریف، this/that، بازنویسی جمله و روش یادگیری لغت.',
    'یا کلید API را در بالا وارد کن تا پاسخ کامل بگیری (اختیاری).',
  ].join('\n');
}
