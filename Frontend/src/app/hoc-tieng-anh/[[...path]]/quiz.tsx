'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useDialog } from '@/components/ui/DialogProvider';
import { Bookmark, Clock, Flag } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/Button';
import { api, base, panel, field, link, Topic, SetInfo, Question, Feedback } from '@/lib/grammar';

function Solution({ result: r }: { result: Feedback }) {
  const pending = r.correct === null;
  const tone = pending ? 'bg-slate-100 text-slate-700' : r.correct
    ? 'bg-emerald-50 text-emerald-900' : 'bg-amber-50 text-amber-950';
  const reason = r.answerFeedback?.endsWith(r.explanation) && r.explanation
    ? r.answerFeedback.slice(0, -r.explanation.length).trim() : r.answerFeedback;
  // Option explanations often quote the same rule and cues in a different order.
  const selectedReason = reason
    ?.replace(/Phương án này không khớp khóa đáp án “[^”]+” đang dùng[.]\s*/g, '')
    .replace(/^Bài làm chưa khớp đáp án “[^”]+”[.]$/, '')
    .replace(/^Đáp án đang dùng: .+[.]$/, match => r.answerFeedback?.endsWith(r.explanation) ? '' : match)
    .trim().split(/(?<=[.!?])\s+/)
    .filter(line => !r.explanation?.includes(line))
    .join(' ');
  const combined = r.correct === false && r.studentAnswer && !selectedReason;
  const sentence = r.sentence?.startsWith('Complete: ')
    ? r.sentence.slice(10).replace(/ \([a-z]+(?: [a-z]+)?\)/i, '').replace(/ Use [^.]+\.$/, '')
    : r.sentence;
  const steps = r.analysisSteps?.filter(step =>
    !['Đáp án', 'Đáp án đang dùng', 'Câu hỏi'].includes(step.label) &&
    step.value !== r.explanation &&
    !(/^(Vì sao chọn|Lý do ngữ pháp)/.test(step.label) && r.explanation?.includes(step.value)));
  const knowledge = r.knowledge || (!r.formula ? r.related : '');
  return (
    <section aria-label="Kết quả và lời giải" className="overflow-hidden rounded-xl border border-slate-200 text-sm leading-relaxed [overflow-wrap:anywhere]">
      <div className={'flex flex-wrap items-center justify-between gap-2 px-4 py-3 ' + tone}>
        <strong>{pending ? 'Chưa chấm' : r.correct ? 'Chính xác' : 'Chưa đúng'}</strong>
        {r.source !== 'missing' && (
          <span className="text-xs font-medium">
            {r.source === 'ai' ? (pending ? 'AI đề xuất' : 'Chấm theo khóa AI') : 'Đáp án chính thức'}
          </span>
        )}
      </div>
      <dl className="grid gap-3 border-b border-slate-100 p-4 sm:grid-cols-2">
        <div>
          <dt className="text-xs font-medium text-slate-500">Câu trả lời của bạn</dt>
          <dd className="mt-1 font-semibold whitespace-pre-wrap">{r.studentAnswer || 'Bạn đã bỏ trống câu này'}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-slate-500">{r.source === 'ai' ? 'Đáp án đề xuất' : pending ? 'Đáp án tham khảo' : 'Đáp án đúng'}</dt>
          <dd className="mt-1 font-semibold text-emerald-800 whitespace-pre-wrap">{r.key}</dd>
        </div>
      </dl>
      <div className="space-y-4 p-4 text-slate-700">
        {pending && <p className="text-xs">Câu này không tính vào điểm và sổ tay câu sai.</p>}
        {r.fillPatterns?.map((pattern, i) => (
          <div key={i} className="rounded-lg bg-slate-50 p-3">
            <h4 className="font-semibold text-slate-900">
              {r.fillPatterns!.length > 1 ? 'Cách điền ' + (i + 1) : 'Đáp án từng chỗ trống'}
            </h4>
            <ol className="mt-1 space-y-1">
              {pattern.map((answers, j) => (
                <li key={j}><span className="text-slate-500">Ô {j + 1} · </span>
                  <span className="font-medium" lang="en">{answers.join(' / ')}</span>
                </li>
              ))}
            </ol>
          </div>
        ))}
        {!!steps?.length && (
          <div>
            <h4 className="font-semibold text-slate-900">Phân tích câu</h4>
            <ol className="mt-2 space-y-3 border-l-2 border-blue-200 pl-4">
              {steps.map(({label, value}, index) => (
                <li key={index}>
                  <p className="text-xs font-semibold text-blue-800">{label}</p>
                  <p className="whitespace-pre-wrap">{value}</p>
                </li>
              ))}
            </ol>
          </div>
        )}
        {r.explanation && (
          <div>
            <h4 className="font-semibold text-slate-900">{pending ? 'Giải thích đề xuất' : r.source === 'ai' ? (combined ? 'Vì sao câu trả lời của bạn chưa phù hợp?' : 'Vì sao chọn đáp án này?') : combined ? 'Vì sao đáp án này đúng và câu trả lời của bạn chưa phù hợp?' : 'Vì sao đáp án này đúng?'}</h4>
            <p className="whitespace-pre-line">{r.explanation}</p>
          </div>
        )}
        {selectedReason && r.studentAnswer && (
          <div>
            <h4 className="font-semibold text-slate-900">
              {r.correct === false ? 'Vì sao câu trả lời của bạn chưa đúng?' : 'Nhận xét về câu trả lời của bạn'}
            </h4>
            <p className="whitespace-pre-line">{selectedReason}</p>
          </div>
        )}
        {(r.formula || knowledge) && (
          <div className="rounded-lg bg-blue-50 p-3 space-y-1 text-blue-950">
            <h4 className="font-semibold">Công thức và kiến thức cần nhớ</h4>
            {r.formula && <p className="font-mono font-medium whitespace-pre-line">{r.formula}</p>}
            {knowledge && knowledge !== r.formula && <p className="whitespace-pre-line">{knowledge}</p>}
          </div>
        )}
        {sentence && (
          <div>
            <h4 className="font-semibold text-slate-900">Câu hoàn chỉnh</h4>
            <p lang="en" className="italic whitespace-pre-line">{sentence}</p>
          </div>
        )}
        {r.translation && (
          <div>
            <h4 className="font-semibold text-slate-900">Dịch nghĩa</h4>
            <p className="whitespace-pre-wrap">{r.translation}</p>
          </div>
        )}
        {!!r.mistakes?.length && (
          <div>
            <h4 className="font-semibold text-slate-900">Lỗi thường gặp</h4>
            <ul className="list-disc space-y-1 pl-5">
              {r.mistakes.map((text, i) => <li key={i} className="whitespace-pre-line">{text}</li>)}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
function QuestionText({q}: {q: Question}) {
  const at = q.targetWord ? q.stem.indexOf(q.targetWord) : -1;
  return (
    <div className="space-y-2">
      {q.needsReview && <span className="inline-block rounded bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900">
        Cần đối chiếu tài liệu · Không tính điểm
      </span>}
      {q.instruction && <p className="text-sm text-slate-600">{q.instruction}</p>}
      <p className="text-base font-semibold leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]" lang="en">
        {q.targetWord && at >= 0 ? <>
          {q.stem.slice(0, at)}<mark className="bg-amber-100 text-inherit underline underline-offset-4">{q.targetWord}</mark>{q.stem.slice(at + q.targetWord.length)}
        </> : q.stem}
      </p>
    </div>
  );
}
function Card({
  q,
  value,
  change,
  feedback,
}: {
  q: Question;
  value: string;
  change: (s: string) => void;
  feedback?: Feedback;
}) {
  const blanks = q.stem.match(/_+/g)?.length || 0;
  return (
    <div className="space-y-4">
      <QuestionText q={q} />
      {q.type === 'unclassified' && q.options.map(o => (
        <p key={o.id}>{o.sourceLabel && <b>{o.sourceLabel}. </b>}{o.text}</p>
      ))}
      {q.type === 'single_choice' ? (
        q.options.map((o, i) => (
          <button
            key={o.id}
            disabled={!!feedback}
            onClick={() => change(o.id)}
            aria-pressed={value === o.id}
            className={
              'flex items-center gap-3 p-3 w-full rounded-xl border text-left whitespace-pre-wrap [overflow-wrap:anywhere] ' +
              (value === o.id
                ? 'border-blue-500 text-blue-800 bg-blue-50'
                : 'border-slate-200 hover:bg-slate-50')
            }
          >
            <b>{o.sourceLabel || String.fromCharCode(65 + i)}</b> {o.text}
          </button>
        ))
      ) : blanks > 1 ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {Array.from({ length: blanks }, (_, i) => {
            const parts = value.split(' ... ');
            while (parts.length < blanks) parts.push('');
            return <label key={i} className="grid gap-1">
              Chỗ trống {i + 1}
              <input className={field + ' w-full'} value={parts[i] || ''} autoComplete="off"
                disabled={!!feedback} maxLength={Math.floor(980 / blanks)}
                onChange={e => {
                  parts[i] = e.target.value;
                  change(parts.some(p => p?.trim()) ? parts.join(' ... ') : '');
                }} />
            </label>;
          })}
        </div>
      ) : (
        <input
          className={field + ' w-full'}
          value={value}
          onChange={(e) => change(e.target.value)}
          autoComplete="off"
          maxLength={1000}
          placeholder="Nhập câu trả lời"
          disabled={!!feedback}
        />
      )}
      {feedback && <Solution result={feedback} />}
    </div>
  );
}
type Exercise = Question & { starred: boolean; answer: string; busy?: boolean; keep?: boolean };
function jump(i: number) {
  document.getElementById('grammar-q-' + i)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
}
function Navigation({
  states,
}: {
  states: { number: number; answered: boolean; marked?: boolean; result?: Feedback }[];
}) {
  return (
    <div className="flex flex-wrap gap-2 max-h-32 lg:max-h-[45vh] overflow-auto p-1">
      {states.map((s) => (
        <button
          key={s.number}
          onClick={() => jump(s.number)}
          title={'Đến câu ' + s.number}
          className={
            'rounded-lg text-xs font-bold h-9 w-9 ' +
            (s.marked ? 'ring-2 ring-amber-500 ' : '') +
            (s.result
              ? s.result.correct === null ? 'bg-slate-100 border-slate-300 text-slate-600' : s.result.correct
                ? 'bg-emerald-100 text-emerald-900'
                : 'bg-rose-100 text-rose-900'
              : s.answered
                ? 'bg-blue-600 text-white'
                : 'bg-slate-100 text-slate-700')
          }
        >
          {s.number}
        </button>
      ))}
    </div>
  );
}
type PracticeProps = {
  topics: Topic[];
  lessonId?: string;
  sets?: SetInfo[];
  refresh?: () => void;
  initial?: string;
};
export function Practice({ topics, lessonId, sets = [], refresh, initial }: PracticeProps) {
  const { user } = useAuth();
  const custom = !initial && !lessonId && topics.length !== 1;
  const [selected, choose] = useState<string[]>([]),
    [setId, selectSet] = useState(''),
    [mode, selectMode] = useState('random'),
    [count, setCount] = useState(20);
  const [run, setRun] = useState(0),
    [filter, selectFilter] = useState('all'),
    [rows, setRows] = useState<Exercise[]>([]),
    [available, setAvailable] = useState(0);
  const [busy, lock] = useState(false),
    [note, show] = useState(''),
    [error, report] = useState('');
  const more = useRef<HTMLDivElement>(null),
    generation = useRef(0);
  const query = useRef<Record<string, unknown>>({});
  async function load(offset: number, token: number) {
    lock(true);
    report('');
    try {
      const result = initial
        ? { ids: [initial], available: 1 }
        : await api('practice', { ...query.current, offset });
      const batch: Exercise[] = [];
      for (let i = 0; i < result.ids.length; i += 60) {
        if (generation.current !== token) return;
        batch.push(...(await api('practice/cards', { ids: result.ids.slice(i, i + 60) })));
      }
      if (generation.current !== token) return;
      const all = query.current.mode === 'all';
      setAvailable(all ? result.available : batch.length);
      if (!offset)
        show(
          !batch.length
            ? 'Không có câu phù hợp.'
            : !all && !initial && batch.length < Number(query.current.count)
              ? 'Chỉ có ' + batch.length + ' câu phù hợp.'
              : '',
        );
      if (batch.length !== result.ids.length)
        throw new Error('Danh sách câu hỏi đã thay đổi. Hãy tải lại bài.');
      setRows((prev) => [
        ...(offset ? prev : []),
        ...batch.map((q) =>
          initial || !all || query.current.retry ? { ...q, answer: '', result: undefined } : q,
        ),
      ]);
    } catch (e: any) {
      if (generation.current === token) report(e.message);
    } finally {
      if (generation.current === token) lock(false);
    }
  }
  function begin(retry = false) {
    const all = !custom || mode === 'all';
    if (!retry)
      query.current = {
        topicIds: selected.length ? selected : topics.map((t) => t.id),
        lessonId,
        setId,
        mode: all ? 'all' : mode,
        count: all ? 60 : count,
      };
    query.current.retry = retry;
    selectFilter('all');
    setRun((n) => n + 1);
    setRows([]);
    setAvailable(0);
    show('');
    void load(0, ++generation.current);
  }
  useEffect(() => {
    if (!custom) begin();
    return () => {
      generation.current++;
    };
  }, [setId, lessonId, initial]);
  const canLoad = rows.length < available;
  useEffect(() => {
    if (!more.current || !canLoad || busy || error) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          observer.disconnect();
          void load(rows.length, generation.current);
        }
      },
      { rootMargin: '400px' },
    );
    observer.observe(more.current);
    return () => observer.disconnect();
  }, [canLoad, busy, rows.length, error]);
  function patch(id: string, data: Partial<Exercise>) {
    setRows((prev) => prev.map((x) => (x.id === id ? { ...x, ...data } : x)));
  }
  async function checkAnswer(q: Exercise, answer: string) {
    if (q.busy || q.result || !answer.trim()) return;
    const token = generation.current;
    patch(q.id, { answer, busy: true });
    report('');
    try {
      const result = await api('answer', { id: q.id, version: q.version, answer });
      if (token !== generation.current) return;
      patch(q.id, { result, busy: false, keep: true });
      if (result.correct !== null && !rows.some(r => typeof r.result?.correct === 'boolean')) refresh?.();
    } catch (e: any) {
      if (token === generation.current) {
        patch(q.id, { busy: false });
        report(e.message);
      }
    }
  }
  const filtered = rows
    .map((q, i) => ({ q, number: i + 1 }))
    .filter(
      ({ q }) =>
        filter === 'all' ||
        q.keep ||
        (filter === 'star' ? q.starred : filter === 'wrong' ? q.result?.correct === false : !q.result),
    );
  const answered = rows.filter((x) => x.result).length;
  return (
    <div className="space-y-4">
      <section className={panel}>
        <div className="flex flex-wrap justify-between items-center gap-3">
          <h2 className="font-bold text-lg">Luyện tập</h2>
          {rows.length > 0 && (
            <Button variant="outline" disabled={busy} onClick={() => begin(true)}>
              Luyện lại toàn bộ
            </Button>
          )}
        </div>
        {sets.length > 0 && (
          <select
            aria-label="Bộ luyện tập"
            className={field + ' w-full'}
            value={setId}
            onChange={(e) => selectSet(e.target.value)}
          >
            <option value="">Tất cả câu đã duyệt trong {lessonId ? 'bài học' : 'chuyên đề'}</option>
            {sets.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title} ({s._count.items} câu)
              </option>
            ))}
          </select>
        )}
        {custom && (
          <>
            <details>
              <summary className="text-blue-700 cursor-pointer font-medium">
                {selected.length ? selected.length + ' chuyên đề đã chọn' : 'Tất cả chuyên đề'}
              </summary>
              <div className="grid sm:grid-cols-2 gap-3 py-4">
                {topics.map((t) => (
                  <label key={t.id} className="flex gap-2">
                    <input
                      type="checkbox"
                      checked={selected.includes(t.id)}
                      onChange={(e) =>
                        choose(e.target.checked ? [...selected, t.id] : selected.filter((x) => x !== t.id))
                      }
                    />
                    {t.title}
                  </label>
                ))}
              </div>
            </details>
            <div className="flex flex-wrap gap-3 items-center">
              <select
                aria-label="Cách luyện"
                className={field}
                value={mode}
                onChange={(e) => selectMode(e.target.value)}
              >
                <option value="all">Toàn bộ</option>
                <option value="random">Ngẫu nhiên</option>
                <option value="new">Chưa làm</option>
                <option value="wrong">Từng làm sai</option>
                <option value="due">Đến hạn ôn</option>
                <option value="star">Cần nhớ</option>
              </select>
              {mode !== 'all' && (
                <label>
                  Số câu{' '}
                  <input
                    className={field + ' w-20'}
                    type="number"
                    min={1}
                    max={200}
                    value={count}
                    onChange={(e) => setCount(+e.target.value)}
                  />
                </label>
              )}
              <Button disabled={busy} onClick={() => begin()}>
                Bắt đầu luyện
              </Button>
            </div>
          </>
        )}
        {note && <p role="status">{note}</p>}
        {error && (
          <p role="alert" className="text-rose-700">
            {error}
          </p>
        )}
      </section>
      {!!rows.length && (
        <div className="grid lg:grid-cols-[minmax(0,1fr)_240px] gap-4 items-start">
          <aside className={panel + ' lg:col-start-2 lg:row-start-1 lg:sticky lg:top-20 lg:p-4'}>
            <b>
              Đã làm {answered}/{available} · Đúng {rows.filter((r) => r.result?.correct).length}
            </b>
            <select
              className={field + ' w-full'}
              aria-label="Lọc câu hỏi"
              value={filter}
              onChange={(e) => {
                selectFilter(e.target.value);
                setRows((prev) => prev.map((q) => ({ ...q, keep: false })));
              }}
            >
              <option value="all">Tất cả</option>
              <option value="new">Chưa làm</option>
              <option value="wrong">Câu sai</option>
              <option value="star">Đã đánh dấu</option>
            </select>
            <Navigation
              states={filtered.map(({ q, number }) => ({
                number,
                answered: !!q.result,
                marked: q.starred,
                result: q.result,
              }))}
            />
          </aside>
          <div key={run} className="space-y-4 min-w-0">
            {filtered.map(({ q, number }) => (
              <article id={'grammar-q-' + number} className={panel + ' scroll-mt-20'} key={q.id}>
                <div className="flex justify-between items-center">
                  <b className="text-blue-700">Câu {number}</b>
                  {user && (
                    <Button
                      size="sm"
                      variant={q.starred ? 'primary' : 'outline'}
                      onClick={async () => {
                        try {
                          const r = await api('star', { id: q.id, starred: !q.starred });
                          patch(q.id, { starred: r.starred });
                        } catch (e: any) {
                          report(e.message);
                        }
                      }}
                    >
                      <Bookmark size={15} />
                      {q.starred ? 'Đã đánh dấu' : 'Cần nhớ'}
                    </Button>
                  )}
                </div>
                <fieldset
                  disabled={q.busy}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && q.type !== 'single_choice') void checkAnswer(q, q.answer);
                  }}
                >
                  <Card
                    q={q}
                    value={q.answer}
                    change={(v) =>
                      q.type === 'single_choice' ? void checkAnswer(q, v) : patch(q.id, { answer: v })
                    }
                    feedback={q.result}
                  />
                </fieldset>
                {q.result ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => patch(q.id, { result: undefined, answer: '', keep: true })}
                  >
                    Làm lại câu này
                  </Button>
                ) : (
                  q.type !== 'single_choice' && (
                    <Button disabled={q.busy || !q.answer.trim()} onClick={() => checkAnswer(q, q.answer)}>
                      Kiểm tra
                    </Button>
                  )
                )}
              </article>
            ))}
            {!filtered.length && !canLoad && <p className={panel}>Không có câu phù hợp với bộ lọc.</p>}
          </div>
        </div>
      )}
      <div ref={more}>
        {busy
          ? 'Đang tải câu hỏi…'
          : canLoad && (
              <Button variant="outline" onClick={() => load(rows.length, generation.current)}>
                Tải thêm câu hỏi
              </Button>
            )}
      </div>
    </div>
  );
}

type Attempt = {
  setId: string;
  id: string;
  title: string;
  questions: Question[];
  deadline: string;
  now: number;
  answers: Record<string, string>;
  flags: string[];
  submitted?: string;
  score: number | null;
};
export function Exam({ id, set, start, refresh }: { id: string; set?: SetInfo; start: boolean; refresh: () => void }) {
  const { showConfirm } = useDialog();
  const [attempt, setAttempt] = useState<Attempt>(),
    [seconds, tick] = useState(0),
    [busy, lock] = useState(false);
  const [notice, message] = useState(''),
    [saved, status] = useState('');
  const offset = useRef(0),
    queue = useRef(Promise.resolve()),
    retry = useRef(0);
  function load(a: Attempt) {
    offset.current = a.now - Date.now();
    tick(Math.max(0, Math.ceil((Date.parse(a.deadline) - a.now) / 1000)));
    setAttempt(a);
    if (a.submitted) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      refresh();
    }
  }
  useEffect(() => {
    if (!start)
      api('attempt/view/' + id, {})
        .then(load)
        .catch((e) => message(e.message));
  }, [id, start]);
  const active = attempt && !attempt.submitted ? attempt.id : null;
  useEffect(() => {
    if (!active || !attempt) return;
    const timer = setInterval(
      () =>
        tick(Math.max(0, Math.ceil((Date.parse(attempt.deadline) - Date.now() - offset.current) / 1000))),
      500,
    );
    return () => clearInterval(timer);
  }, [active]);
  function submit() {
    if (!attempt || busy) return;
    lock(true);
    message('');
    api('attempt/submit/' + attempt.id, { answers: attempt.answers, flags: attempt.flags })
      .then(load)
      .catch((e) => {
        message(e.message);
        retry.current = Date.now() + 3000;
      })
      .finally(() => lock(false));
  }
  useEffect(() => {
    if (active && seconds === 0 && !busy) {
      const timer = setTimeout(submit, Math.max(0, retry.current - Date.now()));
      return () => clearTimeout(timer);
    }
  }, [seconds, active, busy]);
  function edit(changes: Partial<Attempt>, text = false) {
    if (!attempt || busy || !seconds || !active) return;
    const a = { ...attempt, ...changes };
    setAttempt(a);
    status('Đang lưu…');
    const task = queue.current.then(async () => {
      // Coalesce consecutive text edits. Flags and radio selections save immediately.
      if (queue.current !== task) return;
      if (text && seconds > 2) {
        await new Promise((resolve) => setTimeout(resolve, 180));
        if (queue.current !== task) return;
      }
      try {
        const r = await api('attempt/save/' + a.id, { answers: a.answers, flags: a.flags });
        if (r.submitted) load(r);
        else if (queue.current === task) status('Đã lưu');
      } catch {
        status('Chưa lưu được. Kiểm tra kết nối.');
      }
    });
    queue.current = task;
  }
  if (start && !attempt && set && !set.canStart)
    return <p className={panel}>Đề đang chờ duyệt. Bạn có thể làm bài sau khi đề được kích hoạt.</p>;
  if (!attempt)
    return (
      <section className={panel}>
        <p>
          {notice ||
            (start
              ? 'Thời gian tính từ lúc bắt đầu. Hệ thống tự lưu và nộp bài khi hết giờ.'
              : 'Đang mở bài thi…')}
        </p>
        {start && (
          <Button
            disabled={busy}
            onClick={async () => {
              lock(true);
              try {
                const a = await api('attempt/start', { id, topicId: set?.topicId, lessonId: set?.lessonId });
                load(a);
                window.history.replaceState(null, '', base + '/ket-qua/' + a.id);
                refresh();
              } catch (e: any) {
                message(e.message);
              } finally {
                lock(false);
              }
            }}
          >
            Bắt đầu hoặc tiếp tục thi
          </Button>
        )}
      </section>
    );
  const { flags, answers, questions } = attempt;
  const answered = questions.filter((q) => answers[q.id]?.trim()).length;
  const remaining = questions.length - answered;
  const time = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  return (
    <div className="space-y-4">
      <h1 className="font-bold text-xl">{attempt.title}</h1>
      {notice && (
        <p role="alert" className="text-rose-700">
          {notice}
        </p>
      )}
      {active ? (
        <div className="sticky top-16 bg-white border shadow-sm rounded-xl p-3 flex flex-wrap gap-3 items-center z-10">
          <strong
            className={
              'flex items-center gap-2 tabular-nums text-lg ' +
              (seconds <= 60 ? 'text-rose-700' : 'text-blue-800')
            }
          >
            <Clock aria-label="Thời gian còn lại" size={19} />
            {time}
          </strong>
          <div className="flex-1 text-xs">
            <b>
              {answered}/{questions.length} câu
            </b>
            <p className="text-slate-500">{saved}</p>
          </div>
          <Button
            disabled={busy || seconds === 0}
            onClick={async () => {
              if (
                await showConfirm({
                  title: 'Nộp bài thi?',
                  message:
                    'Còn ' +
                    remaining +
                    ' câu chưa trả lời và ' +
                    flags.length +
                    ' câu phân vân. Sau khi nộp, bạn có thể xem lời giải.',
                  confirmText: 'Nộp ngay',
                })
              )
                submit();
            }}
          >
            Nộp bài
          </Button>
        </div>
      ) : (
        <div className={panel + ' flex flex-wrap justify-between items-center gap-3'}>
          <div>
            <b className="text-xl text-blue-700">{attempt.score === null ? 'Chưa chấm' : attempt.score + '/100 điểm'}</b>
            <p className="mt-1">
              Đúng {questions.filter((q) => q.result?.correct).length}/{questions.filter(q=>q.result?.correct !== null).length} câu tính điểm
              {' · '}Chưa chấm {questions.filter(q=>q.result?.correct === null).length} câu
            </p>
          </div>
          <Link className="font-semibold text-blue-700" href={base + '/lich-su/' + attempt.setId}>
            Lịch sử thi
          </Link>
          <Link className={link} href={base + '/thi/' + attempt.setId}>
            Thi lại
          </Link>
        </div>
      )}
      <div className="grid lg:grid-cols-[minmax(0,1fr)_248px] items-start gap-4">
        <aside
          id="exam-nav"
          className={panel + ' lg:col-start-2 lg:row-start-1 lg:sticky lg:top-40 scroll-mt-40 lg:p-4'}
        >
          <h2 className="font-bold">Danh sách câu hỏi</h2>
          <Navigation
            states={questions.map((item, i) => ({
              number: i + 1,
              answered: !!answers[item.id]?.trim(),
              marked: flags.includes(item.id),
              result: item.result,
            }))}
          />
          <p className="text-xs text-slate-600 leading-5">
            {active ? 'Xanh là đã trả lời. Viền vàng là phân vân.' : 'Xanh là đúng, đỏ là sai.'}
          </p>
          {active && remaining > 0 && (
            <Button
              variant="outline"
              onClick={() => jump(questions.findIndex((q) => !answers[q.id]?.trim()) + 1)}
            >
              Đến câu chưa làm
            </Button>
          )}
        </aside>
        <div className="min-w-0 space-y-4">
          {questions.map((q, i) => {
            const marked = flags.includes(q.id);
            return (
              <article
                key={q.id}
                id={'grammar-q-' + (i + 1)}
                className={panel + ' scroll-mt-40 ' + (marked ? 'border-amber-400' : '')}
              >
                <div className="flex items-center justify-between">
                  <b className="text-blue-700">Câu {i + 1}</b>
                  {active && (
                    <Button
                      size="sm"
                      variant="outline"
                      className={marked ? 'text-amber-800 bg-amber-50' : ''}
                      onClick={() =>
                        edit({ flags: marked ? flags.filter((x) => x !== q.id) : [...flags, q.id] })
                      }
                    >
                      <Flag size={14} />
                      {marked ? 'Bỏ dấu' : 'Phân vân'}
                    </Button>
                  )}
                </div>
                <fieldset className="min-w-0" disabled={!!active && (busy || !seconds)}>
                  <Card
                    q={q}
                    value={answers[q.id] || ''}
                    change={(v) => edit({ answers: { ...answers, [q.id]: v } }, q.type !== 'single_choice')}
                    feedback={q.result}
                  />
                </fieldset>
                <button
                  className="lg:hidden text-blue-700 text-xs"
                  onClick={() => document.getElementById('exam-nav')?.scrollIntoView()}
                >
                  ↑ Danh sách câu hỏi
                </button>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
function Pager({ page, go, more }: { page: number; go: (p: number) => void; more: boolean }) {
  return (
    <div className="flex gap-3 items-center">
      <Button variant="outline" disabled={!page} onClick={() => go(page - 1)}>
        Trước
      </Button>
      Trang {page + 1}
      <Button variant="outline" disabled={!more} onClick={() => go(page + 1)}>
        Tiếp
      </Button>
    </div>
  );
}
export function HistoryList({ setId }: { setId?: string }) {
  const [rows, setRows] = useState<any[]>([]),
    [page, go] = useState(0),
    [error, show] = useState('');
  useEffect(() => {
    api('history?page=' + page + (setId ? '&setId=' + encodeURIComponent(setId) : ''))
      .then(setRows)
      .catch((e) => show(e.message));
  }, [page, setId]);
  return (
    <div className={panel}>
      <h1 className="text-xl font-bold">Lịch sử thi</h1>
      {error || (!rows.length && 'Chưa có bài thi.')}
      {rows.map((r) => (
        <article className="border-t pt-3 space-y-2" key={r.id}>
          <h2 className="font-semibold">
            {r.title} · {r.score === null ? 'Chưa chấm' : r.score + '/100'}
          </h2>
          <p>{new Date(r.submitted).toLocaleString('vi-VN')}</p>
          <Link href={base + '/ket-qua/' + r.id} className="text-blue-700 mr-5">
            Xem lời giải
          </Link>
          <Link className="text-blue-700" href={base + '/thi/' + r.setId}>
            Thi lại
          </Link>
        </article>
      ))}
      <Pager page={page} go={go} more={rows.length === 20} />
    </div>
  );
}
export function Review({ topics }: { topics: Topic[] }) {
  const [data, setData] = useState<any>(),
    [mode, filter] = useState('wrong'),
    [topicId, select] = useState(''),
    [page, go] = useState(0),
    [retry, setRetry] = useState(''),
    [version, update] = useState(0),
    [error, show] = useState('');
  useEffect(() => {
    let live = true;
    api('review', { mode, topicId, page })
      .then((d) => {
        if (live) setData(d);
      })
      .catch((e) => show(e.message));
    return () => {
      live = false;
    };
  }, [mode, topicId, page, version]);
  if (retry)
    return (
      <>
        <Button
          variant="secondary"
          onClick={() => {
            setRetry('');
            update(version + 1);
          }}
        >
          ← Sổ tay
        </Button>
        <Practice initial={retry} topics={topics} />
      </>
    );
  return (
    <>
      <h1 className="text-xl font-bold">Sổ tay câu sai</h1>
      <section className={panel}>
        <b>Chuyên đề cần củng cố</b>
        {data?.weak.slice(0, 4).map((t: any) => (
          <p key={t.topicId}>
            {topics.find((a) => a.id === t.topicId)?.title} · Sai {t.wrong}/{t.attempts} lượt
          </p>
        ))}
        <p className="text-slate-500">Ôn sau 1, 3, 7 và 14 ngày. Trả lời sai sẽ bắt đầu lại từ ngày mai.</p>
        <div className="flex gap-3 flex-wrap">
          <select
            className={field}
            value={topicId}
            onChange={(e) => {
              select(e.target.value);
              go(0);
            }}
          >
            <option value="">Tất cả chuyên đề</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
          <select
            className={field}
            value={mode}
            onChange={(e) => {
              filter(e.target.value);
              go(0);
            }}
          >
            <option value="wrong">Từng sai</option>
            <option value="due">Đến hạn ôn</option>
            <option value="star">Cần nhớ</option>
          </select>
        </div>
      </section>
      {error || (data?.total === 0 && 'Chưa có câu phù hợp.')}
      {data?.rows.map((q: any) => (
        <article key={q.id} className={panel}>
          <p className="text-xs text-blue-700">
            {topics.find((t) => t.id === q.topicId)?.title} ·{' '}
            {q.stage >= 4
              ? 'Đã thành thạo'
              : q.due
                ? 'Ôn ngày ' + new Date(q.due).toLocaleDateString('vi-VN')
                : 'Cần nhớ'}
          </p>
          <QuestionText q={q} />
          {q.result && (
            <details>
              <summary className="cursor-pointer">Xem đáp án và giải thích</summary>
              <Solution result={q.result} />
            </details>
          )}
          <div className="flex gap-2">
            <Button onClick={() => setRetry(q.id)}>Làm lại</Button>
            <Button
              variant="outline"
              onClick={() =>
                api('star', { id: q.id, starred: !q.starred })
                  .then(() => update(version + 1))
                  .catch((e) => show(e.message))
              }
            >
              {q.starred ? 'Bỏ dấu' : 'Cần nhớ'}
            </Button>
          </div>
        </article>
      ))}
      <Pager page={page} go={go} more={(page + 1) * 15 < data?.total} />
    </>
  );
}
