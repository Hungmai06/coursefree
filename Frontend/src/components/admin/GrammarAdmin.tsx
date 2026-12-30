'use client';
import { SourceExamReview } from './SourceExamReview';
import { ExamKeys } from './ExamKeys';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { useDialog } from '../ui/DialogProvider';
import { Button } from '../ui/Button';
import { api, field, panel } from '@/lib/grammar';

const admin = (path: string, data: any = {}) => api('admin/' + path, data);
export function EnglishModules({ children }: { children: ReactNode }) {
  const [grammar, select] = useState(false);
  return (
    <>
      <div className="flex gap-2 flex-wrap">
        <Button variant={grammar ? 'secondary' : 'primary'} onClick={() => select(false)}>
          Lấy gốc tiếng Anh
        </Button>
        <Button variant={grammar ? 'primary' : 'secondary'} onClick={() => select(true)}>
          22 chuyên đề ngữ pháp
        </Button>
      </div>
      {grammar ? <GrammarAdmin /> : children}
    </>
  );
}
function Import({ reload }: { reload: () => void }) {
  const [preview, set] = useState<any>(),
    [busy, lock] = useState(false),
    [note, show] = useState(''),
    [token, session] = useState(''),
    [fileName, setFileName] = useState('');
  const send = (action: string, extra = {}) => admin('import', { action, token, ...extra });
  async function upload(file: File) {
    lock(true);
    set(null);
    setFileName(file.name);
    show('Đang chuẩn bị tải tệp…');
    try {
      const { token } = await send('begin');
      session(token);
      const size = 480 * 1024;
      for (let i = 0; i < file.size; i += size) {
        const part = file.slice(i, i + size);
        const data = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(',')[1]);
          reader.onerror = reject;
          reader.readAsDataURL(part);
        });
        await send('part', { token, index: i / size, data });
        show('Tải lên ' + Math.min(100, Math.round((100 * (i + size)) / file.size)) + '%');
      }
      show('Đang kiểm tra liên kết và trùng lặp…');
      set(await send('preview', { token, mode: 'replace', version: '9.0.0' }));
      show('Xem trước · Chưa ghi dữ liệu');
    } catch (e: any) {
      show('Lỗi nhập · ' + e.message);
    } finally {
      lock(false);
    }
  }
  async function commit() {
    lock(true);
    show('Đang ghi…');
    let polling = true;
    const timer = setInterval(
      () =>
        send('status')
          .then(d => { if (polling) show('Đã xử lý ' + d.written + '/' + preview.added); })
          .catch(() => {}),
      500,
    );
    try {
      const d = await send('commit', { confirmReplace: true });
      show('Đã xóa ' + d.removed.total + ' bản ghi cũ (' + d.removed.questions +
        ' câu), thêm ' + d.inserted.total + ' bản ghi mới (' + d.questions + ' câu có đáp án hiển thị). ' +
        d.topics + ' chuyên đề · ' + d.lessons + ' bài · ' + d.practice + ' bộ luyện · ' + d.exams +
        ' đề thi. Đã duyệt và mở toàn bộ nội dung. Số bản ghi lịch sử chỉ có trong bản sao ' + d.archived + '. Bản sao lưu ' + d.backup);
      set(null);
      reload();
    } catch (e: any) {
      show('Lỗi khi ghi · ' + e.message);
    } finally {
      polling = false;
      clearInterval(timer);
      lock(false);
    }
  }
  return (
    <div className={panel}>
      <h2 className="font-bold">Nhập dữ liệu ngữ pháp</h2>
      <p className="text-sm text-slate-600 break-all">
        Chọn Ngu_phap_22_chuyen_de_ALL_IN_ONE_V9.json. Máy chủ sẽ sao lưu trước khi thay thế
        toàn bộ nội dung của 22 chuyên đề. Dữ liệu Lấy gốc tiếng Anh và tài khoản được giữ nguyên.
      </p>
      <input
        type="file"
        accept=".json,application/json"
        onClick={(e) => {
          e.currentTarget.value = '';
        }}
        disabled={busy}
        className="max-w-full"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) upload(file);
        }}
      />
      {fileName && <p className="break-all text-xs text-slate-600">Tệp đã đọc · {fileName}</p>}
      <p role="status" className={'break-words ' + (note.startsWith('Lỗi') ? 'text-rose-700' : 'text-blue-800')}>
        {note}
      </p>
      {preview && (
        <>
          <p>{preview.topics} chuyên đề · {preview.lessons} bài · {preview.practice} bộ luyện · {preview.exams} đề thi</p>
          <p>{preview.sourceExams} đề nguồn · {preview.exams - preview.sourceExams - preview.quickChecks} đề tự biên soạn · {preview.quickChecks} kiểm tra nhanh</p>
          <p>{preview.displayAnswers} câu có đáp án hiển thị · {preview.solutions} lời giải · {preview.proposals} đề xuất AI · {preview.aiKeys} khóa AI · {preview.conflicts} mâu thuẫn OCR</p>
          <div className="rounded-lg bg-amber-50 p-3 text-amber-950 space-y-2">
            <p>Xóa {preview.removed.total} bản ghi cũ ({preview.removed.questions} câu), thêm {preview.added} bản ghi V9. {preview.multipleAnswers} câu có nhiều đáp án · {preview.multiBlank} câu có nhiều chỗ trống · {preview.missing} câu không tính điểm.
              Tổng gồm cả nguồn và liên kết câu với bộ đề.</p>
            <p>Giữ lịch sử tương thích và lưu bản sao đầy đủ. Các chỉnh sửa và phê duyệt nguồn cũ sẽ chỉ còn trong bản sao.
              Toàn bộ đề thi, bộ luyện và câu hỏi sẽ được duyệt và mở ngay khi nhập.
              Đề thiếu thời lượng được tính 1 phút mỗi câu. Hệ thống dùng khóa AI hợp lệ để chấm
              và chỉ hiển thị đáp án cho {preview.missing} câu chưa đủ điều kiện chấm.</p>
          </div>
          <Button disabled={busy} onClick={commit}>
            Sao lưu, thay thế và mở toàn bộ nội dung
          </Button>
        </>
      )}
    </div>
  );
}
const blank = { summary: '', sections: [{ title: 'Kiến thức trọng tâm', items: [''] }] };
function GrammarAdmin() {
  const { showConfirm } = useDialog();
  const [examId, setExamId] = useState('');
  const [data, set] = useState<any>(),
    [tab, select] = useState('Lộ trình'),
    [topicId, topic] = useState(''),
    [lessonId, lesson] = useState(''),
    [filter, filterBy] = useState(''),
    [page, go] = useState(0),
    [search, find] = useState('');
  const [bank, questions] = useState<any>(),
    [draft, edit] = useState<any>(),
    [note, show] = useState(''),
    [version, reload] = useState(0),
    [busy, lock] = useState(false);
  function refresh() {
    reload((v) => v + 1);
  }
  function patch(changes: any) {
    edit({ ...draft, ...changes });
  }
  useEffect(() => {
    admin('list')
      .then(set)
      .catch((e) => show(e.message));
  }, [version]);
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      if (tab === 'Ngân hàng')
        admin('bank', { topicId, lessonId, filter, page, search })
          .then((r) => {
            if (live) questions(r);
          })
          .catch((e) => show(e.message));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [topicId, lessonId, filter, page, version, tab, search]);
  async function run(fn: () => Promise<void>) {
    lock(true);
    show('');
    try {
      await fn();
    } catch (e: any) {
      show(e.message);
    } finally {
      lock(false);
    }
  }
  const topics: any[] = data?.topics || [];
  const selected = topics.find((t) => t.id === topicId);
  const stemField = useRef<HTMLTextAreaElement>(null);
  function open(kind: string, row: any = {}) {
    run(async () => {
      let r = {
        title: '',
        topicId,
        lessonId,
        position: 1,
        minutes: 7,
        seconds: 600,
        count: 10,
        exam: true,
        ...row,
        kind,
      };
      if (row.id && ['lesson', 'set'].includes(kind))
        r = { ...r, ...(await admin('detail', { id: row.id, kind })) };
      if (kind === 'lesson')
        r.raw = JSON.stringify(r.theoryJson ? JSON.parse(r.theoryJson) : blank, null, 2);
      if (kind === 'question') {
        const c = row.card;
        r = {
          ...r,
          type: c?.type || 'single_choice',
          stem: c?.questionDisplay?.stem || c?.stem || '',
          options: c?.options.map((o: any) => o.text).join('\n') || '',
          key: c?.answer.correctOptionIds[0] || c?.answer.acceptedAnswers.join('|') || '',
          targetWord: c?.questionDisplay?.targetWord || '',
          instruction: c?.questionDisplay?.instruction || '',
          translation: c?.translation || '',
          sentence: c?.manualFeedback?.sentence || c?.solutionFeedback?.completedSentence || '',
          steps: c?.manualFeedback?.analysisSteps || c?.solutionFeedback?.analysisSteps || [],
          reasons: c?.manualFeedback?.reasons || c?.options.map((o:any) =>
            c.solutionFeedback?.optionFeedback.find((x:any)=>x.optionId===o.id)?.reason || '') || [],
          explanation: c?.solutionFeedback?.whyCorrect || c?.explanation || (!row.approved && (row.analysis || c?.answer.analysis)?.explanation) || '',
          confirm: false,
        };
      }
      if (kind === 'set') r.raw = r.items?.map((i: any) => i.questionId).join('\n') || '';
      edit(r);
    });
  }
  function save() {
    run(async () => {
      const b = { ...draft };
      if (b.kind === 'lesson') b.theory = JSON.parse(b.raw);
      if (b.kind === 'set') b.ids = b.raw.split(/\s+/).filter(Boolean);
      if (b.kind === 'question' && b.key) b.displayOnly = false;
      if (b.kind === 'question') {
        b.options = b.options.split('\n').filter(Boolean);
        if (b.card?.questionDisplay) {
          b.manualFeedback = { analysisSteps: b.steps.filter((step:any) => step.value.trim()),
            sentence: b.sentence, reasons: b.reasons };
        }
        delete b.card;
      }
      if (b.kind === 'question' && draft.card?.questionDisplay && b.key) {
        const old = draft.card;
        const original = old.answer.correctOptionIds[0] || old.answer.acceptedAnswers.join('|') ||
          old.answer.aiKey?.correctOptionIds[0] || old.answer.aiKey?.acceptedAnswers.join('|');
        if (original !== b.key || b.type !== old.type ||
            b.options.join('\n') !== old.options.map((o:any)=>o.text).join('\n')) {
          if (!await showConfirm('Bạn đã đổi đáp án hoặc phương án. Bạn đã kiểm tra lại lời giải, các bước phân tích và phản hồi từng lựa chọn chưa?')) return;
        }
      }
      await admin(b.kind, b);
      edit(null);
      refresh();
      show('Đã lưu.');
    });
  }
  function input(label: string, key: string, type = 'text') {
    return (
      <label className="grid gap-1">
        {label}
        {type === 'area' ? (
          <textarea
            rows={key === 'raw' ? 12 : 4}
            className={field + ' w-full font-mono'}
            value={draft[key] || ''}
            onChange={(e) => patch({ [key]: e.target.value })}
          />
        ) : (
          <input
            type={type}
            value={draft[key] ?? ''}
            className={field + ' w-full'}
            onChange={(e) => patch({ [key]: type === 'number' ? +e.target.value : e.target.value })}
          />
        )}
      </label>
    );
  }
  function choice(label: string, key: string) {
    return (
      <label className="flex gap-2">
        <input
          type="checkbox"
          checked={!!draft[key]}
          onChange={(e) => patch({ [key]: e.target.checked })}
        />
        {label}
      </label>
    );
  }
  function row(kind: string, r: any) {
    return (
      <button
        key={r.id}
        className="w-full text-left py-3 border-t hover:text-blue-700 break-words"
        onClick={() => open(kind, r)}
      >
        <span className={'text-xs font-semibold ' + (r.published ? 'text-emerald-700' : 'text-amber-700')}>
          {r.published ? 'Đã duyệt đăng' : 'Nháp'} {r.source ? ' · Nguồn' : ''}
          {r.ocr ? ' · OCR' : ''}
          {r.duplicate ? ' · Trùng' : ''}
          {r.missing ? ' · Chỉ hiển thị đáp án' : ''}
        </span>
        <p>
          {r.position && r.position + '. '}
          {r.title || r.card?.questionDisplay?.stem || r.card?.stem} {r._count && ' · ' + r._count.items + ' câu'}
        </p>
        {kind === 'question' && <small className="select-all text-slate-500">{r.id}</small>}
      </button>
    );
  }
  return (
    <div className="text-sm space-y-4">
      <div className="flex gap-2 flex-wrap">
        {['Lộ trình', 'Ngân hàng', 'Bộ luyện và đề', 'Duyệt đề nguồn', 'Duyệt đáp án AI', 'Nhập và duyệt'].map((t) => (
          <Button
            size="sm"
            key={t}
            variant={tab === t ? 'primary' : 'outline'}
            onClick={() => {
              select(t);
              edit(null);
              go(0);
              show('');
            }}
          >
            {t}
          </Button>
        ))}
      </div>
      {data && (
        <p>
          {data.progress} lượt hoàn thành bài · {data.answers.attempts || 0} lượt trả lời ·{' '}
          {data.answers.wrong || 0} sai · {data.results._count} lượt thi · Điểm TB{' '}
          {data.results._avg.score?.toFixed(1) ?? '—'}
        </p>
      )}
      {note && (
        <p role="status" className="bg-blue-50 text-blue-900 p-3 rounded-lg">
          {note}
        </p>
      )}
      {tab === 'Nhập và duyệt' ? (
        <>
          <Import reload={refresh} />
          <section className={panel}>
            <p>
              V9 tự động duyệt và mở tất cả đề, bộ luyện và câu hỏi khi nhập. Có thể mở lại nội dung biên soạn đã ẩn bằng nút bên dưới.
            </p>
            <Button
              disabled={busy}
              onClick={async () => {
                if (
                  await showConfirm(
                    'Bạn đã kiểm tra toàn bộ nội dung biên soạn và muốn công khai, kể cả các mục đã ẩn?',
                  )
                )
                  run(async () => {
                    const r = await admin('publish', { confirm: true });
                    show('Đã duyệt ' + r.questions + ' câu và ' + r.sets + ' bộ.');
                    refresh();
                  });
              }}
            >
              Mở lại nội dung biên soạn
            </Button>
          </section>
        </>
      ) : tab === 'Duyệt đề nguồn' ? (
        <SourceExamReview topics={topics} refresh={refresh}
          inspect={id => { setExamId(id); select('Duyệt đáp án AI'); }} />
      ) : tab === 'Duyệt đáp án AI' && !draft ? (
        <ExamKeys
          sets={data?.sets || []}
          id={examId}
          select={setExamId}
          edit={(q) => open('question', q)}
          editSet={(s) => open('set', s)}
          refresh={refresh}
          version={version}
        />
      ) : draft ? (
        <section className={panel}>
          <div className="flex justify-between">
            <b>{draft.id || 'Thêm mới'}</b>
            <Button variant="secondary" onClick={() => edit(null)}>
              Đóng
            </Button>
          </div>
          {draft.kind !== 'topic' && (
            <select
              className={field}
              value={draft.topicId}
              disabled={draft.kind === 'lesson' && !!draft.id}
              onChange={(e) => patch({ topicId: e.target.value, lessonId: '' })}
            >
              <option value="">Chọn chuyên đề</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          )}
          {['question', 'set'].includes(draft.kind) && (
            <select
              className={field}
              value={draft.lessonId || ''}
              onChange={(e) => patch({ lessonId: e.target.value })}
            >
              <option value="">Cấp chuyên đề</option>
              {topics
                .find((t) => t.id === draft.topicId)
                ?.lessons.map((l: any) => (
                  <option key={l.id} value={l.id}>
                    {l.title}
                  </option>
                ))}
            </select>
          )}
          {draft.kind !== 'question' && input('Tên', 'title')}
          {['topic', 'lesson'].includes(draft.kind) && input('Thứ tự', 'position', 'number')}
          {draft.kind === 'lesson' && (
            <>
              {input('Thời lượng (phút)', 'minutes', 'number')}
              {input('Tóm tắt và các mục lý thuyết (JSON)', 'raw', 'area')}
            </>
          )}
          {draft.kind === 'question' && (
            <>
              {draft.card && (
                <details>
                  <summary>Đối chiếu nguồn, lỗi OCR và bản ghi trùng</summary>
                  <pre className="whitespace-pre-wrap break-all text-xs">
                    {JSON.stringify(draft.card, null, 2)}
                  </pre>
                  {draft.card.sourceOccurrences.map((s: any, i: number) => (
                    <Button
                      key={i}
                      variant="outline"
                      onClick={() =>
                        run(async () =>
                          patch({
                            metadata: (await admin('detail', { kind: 'source', id: s.sourceId }))
                              .metadataJson,
                          }),
                        )
                      }
                    >
                      {s.sourceId} · trang {s.pageStart}
                    </Button>
                  ))}
                  <p className="break-all">{draft.metadata}</p>
                </details>
              )}
              {(draft.analysis || draft.card?.answer.analysis) && (
                <p className="text-indigo-900 bg-indigo-50 p-3 rounded-xl">
                  AI đề xuất · {draft.suggestion || draft.card.answer.displayAnswer?.texts?.join(' / ') || draft.card.answer.analysis?.optionText}.
                  Kiểm tra nội dung và chọn phương án đúng theo văn bản, kể cả khi thứ tự đã đổi.
                </p>
              )}
              {draft.card?.answer.candidate && (
                <p className="text-amber-900 bg-amber-50 p-3 rounded-xl">
                  OCR chưa xác nhận · {draft.card.answer.candidate.sourceLabel} ·{' '}
                  {draft.card.answer.candidate.optionText} · {draft.card.answer.candidate.sourceId} trang{' '}
                  {draft.card.answer.candidate.page}
                </p>
              )}
              {(draft.repair || draft.card?.answer.proposedFormatRepair || draft.card?.pendingAnswer?.proposedFormatRepair) && (
                <div className="p-3 rounded-xl bg-amber-50 space-y-2">
                  <b>Đề xuất khôi phục OCR</b>
                  <p>{(draft.repair || draft.card.answer.proposedFormatRepair || draft.card.pendingAnswer.proposedFormatRepair).after.stem}</p>
                  <Button variant="outline" onClick={()=>{
                    const repaired=(draft.repair || draft.card.answer.proposedFormatRepair || draft.card.pendingAnswer.proposedFormatRepair).after;
                    patch({ stem:repaired.stem, type:repaired.type, options:repaired.options.map((o:any)=>o.text).join('\n'), key:'', confirm:false, complete:false });
                  }}>Đưa bản sửa vào biểu mẫu để đối chiếu</Button>
                </div>
              )}
              {draft.card?.questionDisplay && <>
                {input('Từ cần nhấn mạnh trong câu', 'targetWord')}
                {input('Hướng dẫn làm câu hỏi', 'instruction')}
              </>}
              <label className="grid gap-1">
                Câu hỏi
                <textarea ref={stemField} rows={4} className={field + ' w-full font-mono'}
                  value={draft.stem} onChange={e => patch({ stem: e.target.value })} />
              </label>
              <div className="flex flex-wrap gap-3 items-center">
                <Button variant="outline" onClick={() => {
                  const el = stemField.current;
                  if (!el) return;
                  const pos = el.selectionStart;
                  patch({ stem: el.value.slice(0, pos) + '_____' + el.value.slice(el.selectionEnd) });
                  el.focus();
                  requestAnimationFrame(() => el.setSelectionRange(pos + 5, pos + 5));
                }}>Chèn _____ tại con trỏ</Button>
                <span>{draft.stem.match(/_+/g)?.length || 0} chỗ trống</span>
              </div>
              <p className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3" lang="en">{draft.stem}</p>
              <select
                className={field}
                value={draft.type}
                onChange={(e) => patch({ type: e.target.value, key: '' })}
              >
                {Object.entries({
                  single_choice: 'Trắc nghiệm',
                  fill_in: 'Điền từ',
                  verb: 'Chia động từ',
                  correction: 'Sửa lỗi',
                  rewrite: 'Viết lại câu',
                  unclassified: 'Chưa phân loại',
                }).map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
              {draft.type === 'unclassified' && input('Phương án nguồn, mỗi dòng một lựa chọn', 'options', 'area')}
              {draft.type === 'single_choice' ? (
                <>
                  {input('Phương án, mỗi dòng một lựa chọn', 'options', 'area')}
                  <select
                    className={field}
                    value={draft.key}
                    onChange={(e) => patch({ key: e.target.value })}
                  >
                    <option value="">Chọn đáp án đúng</option>
                    {draft.options
                      .split('\n')
                      .filter(Boolean)
                      .map((s: string, i: number) => (
                        <option key={i} value={draft.card?.options[i]?.id ?? 'o' + (i + 1)}>
                          {s}
                        </option>
                      ))}
                  </select>
                </>
              ) : (
                input('Đáp án chấp nhận, ngăn bằng |', 'key')
              )}
              {input('Lời giải tiếng Việt', 'explanation', 'area')}
              {draft.card?.questionDisplay && (
                <details className="space-y-3">
                  <summary className="font-semibold cursor-pointer">Phân tích câu, phản hồi từng phương án và dịch nghĩa</summary>
                  <p className="text-sm text-slate-600">Khi sửa đáp án, kiểm tra lại từng bước và phương án. Xóa nội dung của bước không còn phù hợp.</p>
                  {draft.steps.map((step:any,i:number) => (
                    <label key={i} className="grid gap-1">{step.label}
                      <textarea className={field} value={step.value} onChange={e =>
                        patch({ steps:draft.steps.map((s:any,j:number)=>j===i ? {...s,value:e.target.value} : s) })} />
                    </label>
                  ))}
                  {draft.type === 'single_choice' && draft.options.split('\n').filter(Boolean).map((text:string,i:number) => (
                    <label key={i} className="grid gap-1">Phản hồi khi chọn {text}
                      <textarea className={field} value={draft.reasons[i] || ''} onChange={e => {
                        const reasons = [...draft.reasons];
                        reasons[i] = e.target.value;
                        patch({reasons});
                      }} />
                    </label>
                  ))}
                  {input('Câu hoàn chỉnh', 'sentence', 'area')}
                  {input('Dịch nghĩa', 'translation', 'area')}
                </details>
              )}
              {draft.source && !draft.approved && !draft.key && !draft.card?.pendingAnswer &&
                choice('Chỉ duyệt nội dung. Hiện gợi ý AI sau khi nộp, không tính điểm câu này.', 'displayOnly')}
            </>
          )}
          {draft.kind === 'set' && (
            <>
              {!draft.id && choice('Đề thi online', 'exam')}
              {draft.exam && input('Thời gian (giây)', 'seconds', 'number')}
              {draft.hash && (draft.exam || JSON.parse(draft.metadataJson || '{}').scope) ? (
                <div className="flex items-center gap-2 flex-wrap">
                  <span>{draft.exam ? 'Đề thi' : 'Bộ luyện'} cố định · {draft.items.length} câu theo thứ tự gốc</span>
                  <Button
                    variant="outline"
                    onClick={() => {
                      setExamId(draft.id);
                      select('Duyệt đáp án AI');
                      edit(null);
                    }}
                  >
                    Xem đáp án
                  </Button>
                </div>
              ) : (
                <>
                  {input('Số câu ngẫu nhiên', 'count', 'number')}
                  <Button
                    variant="outline"
                    onClick={() =>
                      run(async () => {
                        const r = await admin('random', draft);
                        patch({ raw: r.ids.join('\n') });
                        show('Chọn được ' + r.ids.length + '/' + draft.count + ' câu.');
                      })
                    }
                  >
                    Chọn ngẫu nhiên
                  </Button>
                  {input('ID câu hỏi, mỗi dòng một ID', 'raw', 'area')}
                </>
              )}
            </>
          )}
          {draft.source &&
            choice('Đã đối chiếu đủ nội dung gốc, câu dẫn, đoạn văn, hình và phương án.', 'complete')}
          {(draft.kind === 'question' || draft.source) &&
            choice('Tôi đã kiểm tra nội dung, đáp án, OCR và xác nhận quyền sử dụng.', 'confirm')}
          {choice('Xuất bản', 'published')}
          <div className="flex gap-2">
            <Button disabled={busy} onClick={save}>
              Lưu
            </Button>
            {draft.kind === 'lesson' && draft.id && (
              <Button
                variant="danger"
                onClick={async () => {
                  if (await showConfirm('Xóa bài khỏi lộ trình và giữ lịch sử?'))
                    run(async () => {
                      await admin('delete', { id: draft.id });
                      edit(null);
                      refresh();
                    });
                }}
              >
                Xóa bài
              </Button>
            )}
          </div>
        </section>
      ) : (
        <section className={panel}>
          <div className="flex gap-2 flex-wrap">
            <select
              className={field}
              value={topicId}
              onChange={(e) => {
                topic(e.target.value);
                lesson('');
                go(0);
              }}
            >
              <option value="">Mọi chuyên đề</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.position}. {t.title}
                </option>
              ))}
            </select>
            {selected && tab !== 'Lộ trình' && (
              <select
                className={field}
                value={lessonId}
                onChange={(e) => {
                  lesson(e.target.value);
                  go(0);
                }}
              >
                <option value="">Mọi bài</option>
                {selected.lessons.map((l: any) => (
                  <option key={l.id} value={l.id}>
                    {l.title}
                  </option>
                ))}
              </select>
            )}
          </div>
          {tab === 'Lộ trình' ? (
            <>
              <Button onClick={() => open('topic')}>Thêm chuyên đề</Button>{' '}
              <Button variant="outline" onClick={() => open('lesson')}>
                Thêm bài
              </Button>
              {(selected ? [selected] : topics).map((t) => (
                <div key={t.id}>
                  {row('topic', t)}
                  <div className="pl-5">{t.lessons.map((l: any) => row('lesson', l))}</div>
                </div>
              ))}
            </>
          ) : tab === 'Ngân hàng' ? (
            <>
              <div className="flex gap-2 flex-wrap">
                <input
                  placeholder="Tìm ID hoặc nội dung"
                  className={field}
                  value={search}
                  onChange={(e) => {
                    find(e.target.value);
                    go(0);
                  }}
                />
                <select
                  className={field}
                  value={filter}
                  onChange={(e) => {
                    filterBy(e.target.value);
                    go(0);
                  }}
                >
                  {Object.entries({
                    '': 'Tất cả',
                    ai: 'Có phân tích AI',
                    missing: 'Chưa đủ dữ liệu chấm',
                    review: 'Cần kiểm tra lại',
                    source: 'Nguồn chờ duyệt',
                    ocr: 'Lỗi OCR hoặc định dạng',
                    format: 'Lỗi định dạng',
                    duplicate: 'Trùng',
                    authored: 'Biên soạn',
                    published: 'Đã duyệt đăng',
                  }).map(([k, t]) => (
                    <option key={k} value={k}>
                      {t}
                    </option>
                  ))}
                </select>
                <Button onClick={() => open('question')}>Thêm câu</Button>
              </div>
              <div>{bank?.rows.map((q: any) => row('question', q))}</div>
              <div className="flex items-center gap-3">
                <Button variant="outline" disabled={!page} onClick={() => go(page - 1)}>
                  Trước
                </Button>
                Trang {page + 1} · {bank?.total} câu
                <Button
                  variant="outline"
                  disabled={(page + 1) * 20 >= bank?.total}
                  onClick={() => go(page + 1)}
                >
                  Tiếp
                </Button>
              </div>
            </>
          ) : (
            <>
              <Button onClick={() => open('set')}>Tạo bộ luyện hoặc đề thi</Button>
              {data?.sets
                .filter(
                  (s: any) => (!topicId || s.topicId === topicId) && (!lessonId || s.lessonId === lessonId),
                )
                .map((s: any) => row('set', s))}
            </>
          )}
        </section>
      )}
    </div>
  );
}
