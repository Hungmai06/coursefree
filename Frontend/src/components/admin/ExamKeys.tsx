'use client';
import { useEffect, useState } from 'react';
import { api, field, panel } from '@/lib/grammar';
import { Button } from '../ui/Button';

const labels: Record<string, string> = {
  ai_enabled: 'Đã bật chấm AI',
  display_only: 'Chỉ hiển thị · Chưa chấm',
  ai_analyzed_unverified: 'AI chờ duyệt',
  author_keyed: 'Tự biên soạn',
  source_sample_verified: 'Nguồn đã đối chiếu',
  verified: 'Đã xác nhận',
  source_candidate_unverified: 'OCR đề xuất',
  missing: 'Chưa có đáp án',
  pending: 'Chờ xác nhận',
  conflict: 'Mâu thuẫn OCR',
};

type Entry = {
  id: string; revisionId: string; originalId: string; position: number; status: string;
  aiReady: boolean; ocrIssue: boolean; suggestion?: string;
  eligible: boolean; conflict: boolean; approved: boolean; published: boolean; value: string;
  options: { id: string; label: string; text: string }[];
  analysis?: { proposedAcceptedAnswers?: string[]; proposedOptionId?: string; proposedLabel: string; optionText: string; agreesWithOcrCandidate: boolean | null;
    explanation: string | null; method: string };
  candidate?: { sourceId: string; page: number; sourceLabel: string; optionText: string; ocrText: string };
  analysisReview?: { reason: string };
  card: { stem: string; questionDisplay?: {stem:string}; explanation?: string; answer: { evidenceSourceIds?: string[] };
    sourceOccurrences: { sourceId: string; pageStart: number }[];
    review?: { method: string; reviewedAt: string; reviewerId: string } };
};
const groups: [string, (e: Entry) => boolean][] = [
  ['Tất cả', () => true],
  ['AI phân tích', e => !!e.analysis],
  ['Trùng OCR', e => e.analysis?.agreesWithOcrCandidate === true],
  ['Lỗi OCR cần kiểm tra', e => e.ocrIssue],
  ['Mâu thuẫn OCR', e => e.conflict],
  ['Chưa có đáp án', e => e.status === 'missing'],
  ['Chỉ có OCR', e => e.status === 'source_candidate_unverified'],
  ['Nguồn đã đối chiếu', e => e.status === 'source_sample_verified'],
  ['Cần kiểm tra riêng', e => !e.eligible && !e.approved],
  ['Đã duyệt', e => e.approved],
];

export function ExamKeys({ sets, id, select, edit, editSet, refresh, version }: {
  sets: any[]; id: string; select: (id: string) => void; edit: (row: Entry) => void;
  editSet: (row: any) => void; refresh: () => void; version: number;
}) {
  const [data, setData] = useState<{ entries: Entry[]; sourceId?: string; complete: boolean }>(),
    [stats, setStats] = useState<any>(),
    [ocrOnly, showOCR] = useState(false),
    [mode, setMode] = useState('verify'),
    [keys, changeKeys] = useState<Record<string,string>>({}),
    [message, show] = useState(''),
    [filter, choose] = useState(0),
    [source, view] = useState<any>(),
    [aiOnly, restrict] = useState(false),
    [checked, mark] = useState<string[]>([]),
    [notes, write] = useState<Record<string,string>>({}),
    [confirmed, confirm] = useState(false),
    [busy, lock] = useState(false);
  useEffect(() => {
    let live = true;
    api('admin/answer-stats', {}).then(d=>{ if(live) setStats(d); }).catch(e=>{ if(live) show(e.message); });
    return ()=>{live=false;};
  },[version]);
  useEffect(() => {
    let live = true;
    setData(undefined);
    view(null);
    mark([]);
    write({});
    changeKeys({});
    setMode("verify");
    confirm(false);
    choose(0);
    if (id) api('admin/keys', { id })
      .then(d => { if (live) setData(d); })
      .catch(e => { if (live) show(e.message); });
    return () => { live = false; };
  }, [id, version]);

  async function inspect(sourceId: string) {
    try {
      const res = await api('admin/detail', { kind: 'source', id: sourceId });
      view(JSON.parse(res.metadataJson));
    } catch (e: any) { show(e.message); }
  }
  const current = sets.find(s => s.id === id);
  const counts = stats?.counts || {};
  const available = sets.filter(s => (!aiOnly || counts[s.id]?.ai) && (!ocrOnly || counts[s.id]?.ocr));
  const entries = data?.entries ?? [];
  const visible = entries.filter(groups[filter][1]);
  const ready = visible.filter(e => mode === 'ai' ? e.aiReady : e.eligible);
  const approved = entries.filter(e => e.approved && e.published).length;
  const selected = ready.filter(e => checked.includes(e.id));
  function changeSelection(ids: string[]) {
    mark(ids);
    confirm(false);
  }
  async function approve() {
    lock(true);
    show('');
    try {
      const selections = selected.map(e => ({ id: e.id, revisionId: e.revisionId, key: mode === 'verify' ? keys[e.id] : undefined, explanation: notes[e.id] }));
      const result = await api('admin/approve-keys', { id, selections, mode, confirm: confirmed, complete: confirmed });
      show('Đã duyệt và đăng ' + result.approved + ' câu. Trạng thái xuất bản đề được giữ nguyên.');
      changeSelection([]);
      refresh();
    } catch (e: any) { show(e.message); }
    finally { lock(false); }
  }
  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-bold text-lg">Đáp án AI theo đề và bộ luyện</h2>
        <label className="flex gap-2 items-center">
          <input type="checkbox" checked={ocrOnly} disabled={busy} onChange={e=>{
            showOCR(e.target.checked);
            if (e.target.checked && !counts[id]?.ocr) select('');
          }} />
          Đề có lỗi OCR
        </label>
        <label className="flex gap-2 items-center">
          <input type="checkbox" checked={aiOnly} disabled={busy} onChange={e => {
            restrict(e.target.checked);
            if (e.target.checked && !counts[id]?.ai) select('');
            show('');
          }} />
          Có phân tích AI ({sets.filter(s => counts[s.id]?.ai).length})
        </label>
      </div>
      {stats && <div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {Object.entries({official:'Chính thức / nguồn đối chiếu', authored:'Tự biên soạn', ai:'AI phân tích', missing:'Chưa có đáp án'}).map(([k,label])=>(
            <div key={k} className="rounded-xl bg-slate-50 border p-3">
              <p className="text-xs text-slate-600">{label}</p>
              <b className="text-xl text-blue-800">{stats.totals[k].toLocaleString('vi-VN')}</b>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-slate-600">Tính theo ID nguồn, gồm cả câu dùng chung. Đã bật chấm AI {stats.totals.aiGrading} · Cần kiểm tra OCR {stats.totals.ocr}</p>
      </div>}
      <select aria-label="Chọn đề thi hoặc bộ luyện" className={field + ' w-full min-w-0 truncate'} value={id}
        disabled={busy} onChange={e => { select(e.target.value); show(''); }}>
        <option value="">Chọn trong {available.length} đề thi và bộ luyện</option>
        {available.map((s, i) => (
          <option key={s.id} value={s.id}>
            {i + 1}. {s.exam ? 'Thi' : 'Luyện'} · {s.title} · {s._count.items} câu {counts[s.id]?.ai ? '· AI ' + counts[s.id].ai : ''} {counts[s.id]?.ocr ? '· OCR ' + counts[s.id].ocr : ''}
            {s.published ? ' · Đã đăng' : ' · Nháp'} ({s.id})
          </option>
        ))}
      </select>
      {message && <p role="status" className="rounded-lg bg-slate-100 p-3 font-medium">{message}</p>}
      {data && current && (
        <>
          <div className="flex flex-wrap justify-between gap-3 items-center">
            <div>
              <h3 className="font-semibold">{current.title}</h3>
              <p className="text-slate-600">{approved}/{entries.length} câu đã duyệt và đăng · {current.published ? 'Đề đã đăng' : 'Đề nháp'}</p>
            </div>
            <Button variant="outline" disabled={busy} onClick={() => editSet(current)}>{current.exam ? 'Thời gian và xuất bản đề' : 'Xuất bản bộ luyện'}</Button>
          </div>
          <div className="flex flex-wrap gap-2">
            {groups.map(([name, test], i) => (
              <Button key={name} size="sm" variant={filter === i ? 'primary' : 'outline'}
                aria-pressed={filter === i} disabled={busy} onClick={() => { choose(i); changeSelection([]); }}>
                {name} ({entries.filter(test).length})
              </Button>
            ))}
          </div>
          {data.sourceId && (
            <div className="space-y-2">
              <p className="bg-amber-50 text-amber-900 p-3 rounded-lg">
                Đối chiếu đề gốc trước khi duyệt. Câu mâu thuẫn, thiếu đáp án, trùng hoặc có lỗi định dạng cần kiểm tra riêng.
                Câu chỉ duyệt nội dung sẽ hiện gợi ý sau khi nộp và không tính điểm.
              </p>
              <Button variant="outline" onClick={() => inspect(data.sourceId!)}>
                Thông tin đề gốc · {data.sourceId}
              </Button>
            </div>
          )}
          {source && (
            <div role="dialog" aria-label="Tài liệu nguồn" className="fixed inset-0 z-[100] grid place-items-center p-4 bg-slate-900/40">
              <div className={panel + ' max-w-lg max-h-[80vh] overflow-auto break-all'}>
                <h3 className="font-bold">{source.id} · {source.path}</h3>
                <p>{source.archive}</p>
                <p>{source.pages} trang · {source.ocrPages} trang OCR</p>
                <p className="text-slate-500">Gói chỉ chứa thông tin tham chiếu. Mở tài liệu trong kho nguồn để đối chiếu.</p>
                <Button onClick={() => view(null)}>Đóng</Button>
              </div>
            </div>
          )}
          {visible.some(e=>e.eligible) && data.complete && (
            <label className="block font-semibold">Cách sử dụng đáp án
              <select className={field+' w-full mt-1'} value={mode} disabled={busy} onChange={e=>{setMode(e.target.value);changeSelection([]);}}>
                <option value="verify">Xác nhận đáp án chính thức sau khi kiểm tra</option>
                <option value="ai">Bật chấm bằng khóa AI · Giữ nhãn AI đề xuất</option>
              </select>
            </label>
          )}
          {ready.length > 0 && data.complete && (
            <fieldset disabled={busy} className="sticky top-0 z-10 space-y-2 bg-white border rounded-xl shadow-sm p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex gap-2 items-center font-semibold">
                  <input type="checkbox" checked={selected.length === ready.length}
                    onChange={e => changeSelection(e.target.checked ? ready.map(q => q.id) : [])} />
                  Chọn {ready.length} câu đủ điều kiện
                </label>
                <Button disabled={!selected.length || !confirmed || busy} onClick={approve}>
                  {busy ? 'Đang duyệt…' : (mode === 'ai' ? 'Bật chấm AI cho ' : 'Duyệt và đăng ') + selected.length + ' câu'}
                </Button>
              </div>
              <label className="flex gap-2 items-start text-sm">
                <input type="checkbox" className="mt-1" checked={confirmed} disabled={!selected.length}
                  onChange={e => confirm(e.target.checked)} />
                Tôi đã kiểm tra đủ nội dung gốc, phương án, đáp án, lời giải và quyền sử dụng các câu đã chọn.
              </label>
              {selected.some(e => !(notes[e.id] ?? e.analysis?.explanation)?.trim()) &&
                <p className="text-xs text-amber-800">Câu thiếu lời giải sẽ chỉ hiển thị đáp án.</p>}
            </fieldset>
          )}
          {!visible.length && <p className="py-4 text-slate-500">Không có câu trong nhóm này.</p>}
          <div className="divide-y">
            {visible.map(e => (
              <article key={e.id} className="py-5 space-y-3 break-words">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-2 font-bold">
                    {(mode === "ai" ? e.aiReady : e.eligible) && data.complete && <input type="checkbox" disabled={busy} checked={checked.includes(e.id)}
                      onChange={ev => changeSelection(ev.target.checked ? [...checked, e.id] : checked.filter(k => k !== e.id))} />}
                    Câu {e.position}
                  </label>
                  <span className={'rounded-md px-2 py-1 text-xs font-semibold ' +
                    (e.approved ? 'bg-emerald-50 text-emerald-800' : e.conflict || e.status === 'missing'
                      ? 'bg-rose-50 text-rose-700' : 'bg-indigo-50 text-indigo-800')}>
                    {e.conflict && !e.approved ? labels.conflict : labels[e.status] || e.status}
                  </span>
                  <span className="text-xs text-slate-500">{e.originalId} · {e.published ? 'Đã đăng' : 'Nháp'}</span>
                </div>
                <p className="font-medium whitespace-pre-wrap">{e.card.questionDisplay?.stem ?? e.card.stem}</p>
                <ul className="grid sm:grid-cols-2 gap-2">
                  {e.options.map(o => <li key={o.id} className="rounded-lg border px-3 py-2"><b>{o.label}.</b> {o.text}</li>)}
                </ul>
                {e.analysis && (
                  <div className="bg-indigo-50 text-indigo-950 rounded-lg p-3 space-y-1">
                    <p><b>AI đề xuất {e.analysis.proposedLabel && '· ' + e.analysis.proposedLabel} </b>{e.suggestion || e.analysis.optionText}</p>
                    {e.ocrIssue && <p className="text-rose-800 font-medium">Kiểm tra OCR và nội dung gốc trước khi xác nhận riêng.</p>}
                    {mode === 'verify' && e.eligible && (
                      <label className="block mt-2 font-medium">Đáp án xác nhận
                        {e.options.length ? <select className={field+' w-full mt-1'} disabled={busy}
                          value={keys[e.id] ?? e.analysis.proposedOptionId ?? ''}
                          onChange={ev=>{changeKeys({...keys,[e.id]:ev.target.value});confirm(false);}}>
                          {e.options.map(o=><option key={o.id} value={o.id}>{o.label}. {o.text}</option>)}
                        </select> : <input className={field+' w-full mt-1'} disabled={busy}
                          value={keys[e.id] ?? e.analysis.proposedAcceptedAnswers?.join('|') ?? e.suggestion ?? ''}
                          onChange={ev=>{changeKeys({...keys,[e.id]:ev.target.value});confirm(false);}} />}
                      </label>
                    )}
                    <p className="text-xs break-all">{e.analysis.method}</p>
                    {e.eligible ? (
                      <label className="block pt-2">Lời giải cho học viên
                        <textarea className={field + ' w-full mt-1 bg-white'} rows={2} maxLength={12000}
                          placeholder="Chưa có lời giải. Nhập lời giải đã kiểm tra…" disabled={busy}
                          value={notes[e.id] ?? e.analysis.explanation ?? ''}
                          onChange={ev => { write({ ...notes, [e.id]: ev.target.value }); confirm(false); }} />
                      </label>
                    ) : e.analysis.explanation && <p>{e.analysis.explanation}</p>}
                  </div>
                )}
                {e.analysisReview && <p className="text-amber-800">{e.analysisReview.reason}</p>}
                {e.candidate && (
                  <div className="text-amber-900 bg-amber-50 p-3 rounded-lg">
                    <p><b>OCR · {e.candidate.sourceLabel}.</b> {e.candidate.optionText}</p>
                    <p className="text-xs">{e.candidate.ocrText}</p>
                  </div>
                )}
                {e.value && <p className="font-semibold text-emerald-700">{e.status === 'ai_enabled' ? 'Đang chấm theo AI' : e.approved ? 'Đáp án đã duyệt' : 'Đáp án đang kiểm tra'} · {e.value}</p>}
                {e.card.explanation && <p>{e.card.explanation}</p>}
                {e.card.review && <p className="text-xs text-slate-500">{e.card.review.method === 'auto_import' ? 'Tự động duyệt khi nhập' : 'Người kiểm tra ' + e.card.review.reviewerId} · {new Date(e.card.review.reviewedAt).toLocaleString('vi-VN')}</p>}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={busy} onClick={() => edit({...e, card: {...e.card, explanation: notes[e.id] ?? e.card.explanation}})}>
                    Sửa và kiểm duyệt
                  </Button>
                  {e.card.sourceOccurrences.map((s, i) => (
                    <Button size="sm" key={i} variant="outline" onClick={() => inspect(s.sourceId)}>
                      {s.sourceId} · trang {s.pageStart}
                    </Button>
                  ))}
                  {e.candidate && (
                    <Button size="sm" variant="outline" onClick={() => inspect(e.candidate!.sourceId)}>
                      OCR · {e.candidate.sourceId} · trang {e.candidate.page}
                    </Button>
                  )}
                  {e.card.answer.evidenceSourceIds?.map(s => (
                    <Button size="sm" key={s} variant="outline" onClick={() => inspect(s)}>Đối chiếu · {s}</Button>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
