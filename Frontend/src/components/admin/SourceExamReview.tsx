'use client';

import { useEffect, useState } from 'react';
import { api, field, panel } from '@/lib/grammar';
import { Button } from '../ui/Button';

type Entry = {
  id: string;
  title: string;
  topicId: string;
  count: number;
  aiCount: number;
  reason: string;
  version: string;
};

export function SourceExamReview({ topics, inspect, refresh }: {
  topics: { id: string; title: string }[];
  inspect: (id: string) => void;
  refresh: () => void;
}) {
  const [rows, setRows] = useState<Entry[]>();
  const [topicId, setTopic] = useState('');
  const [ids, select] = useState<string[]>([]);
  const [minutes, setMinutes] = useState('');
  const [confirmed, confirm] = useState(false);
  const [approveAI, setAI] = useState(false);
  const [busy, lock] = useState(false);
  const [message, show] = useState('');
  const [version, reload] = useState(0);
  useEffect(() => {
    let live = true;
    setRows(undefined);
    api('admin/source-queue', {}).then(r => { if (live) setRows(r); })
      .catch(e => { if (live) show(e.message); });
    return () => { live = false; };
  }, [version]);
  const visible = (rows || []).filter(r => !topicId || r.topicId === topicId);
  const ready = visible.filter(r => !r.reason);
  const selected = ready.filter(r => ids.includes(r.id));
  const keys = selected.reduce((n, r) => n + r.aiCount, 0);
  const duration = Number(minutes);
  function choose(next: string[]) {
    select(next);
    confirm(false);
    setAI(false);
  }
  async function activate() {
    lock(true);
    show('');
    try {
      const result = await api('admin/activate-exams', {
        selections: selected.map(({ id, version }) => ({ id, version })),
        seconds: duration * 60, confirm: confirmed, approveAI,
      });
      show('Đã kích hoạt ' + result.activated + ' đề và duyệt ' + result.approvedKeys + ' khóa AI.');
      choose([]);
      reload(n => n + 1);
      refresh();
    } catch (e: any) {
      show(e.message);
    } finally {
      lock(false);
    }
  }
  return (
    <section className={panel}>
      <h2 className="font-bold text-lg">Duyệt hàng loạt đề nguồn</h2>
      <p>Đề V9 tự mở khi nhập. Danh sách này chỉ dùng cho đề đã ẩn hoặc chưa xuất bản.</p>
      {message && <p role="status" className="font-medium text-blue-800">{message}</p>}
      {!rows && !message && <p>Đang kiểm tra các đề…</p>}
      {rows?.length === 0 && <p className="text-emerald-700">Không còn đề nguồn chờ duyệt.</p>}
      {!!rows?.length && <fieldset disabled={busy} className="space-y-4">
        <div className="flex flex-wrap gap-3 items-center">
          <select aria-label="Chuyên đề" className={field} value={topicId}
            onChange={e => { setTopic(e.target.value); choose([]); }}>
            <option value="">Tất cả chuyên đề</option>
            {topics.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
          <label>Thời lượng mỗi đề (phút){' '}
            <input className={field + ' w-24'} type="number" min="1" max="1440" value={minutes}
              onChange={e => { setMinutes(e.target.value); confirm(false); }} />
          </label>
        </div>
        <label className="flex gap-2">
          <input type="checkbox" disabled={!ready.length} checked={!!ready.length && selected.length === ready.length}
            onChange={e => choose(e.target.checked ? ready.map(r => r.id) : [])} />
          Chọn {ready.length} đề đủ điều kiện trong {visible.length} đề chờ duyệt
        </label>
        <div className="divide-y max-h-96 overflow-auto border rounded-xl">
          {[...ready, ...visible.filter(r => r.reason)].map(row => (
            <div key={row.id} className="flex flex-wrap items-center gap-3 p-3">
              <label className="flex flex-1 gap-2 items-start min-w-[12rem]">
                <input className="mt-1" type="checkbox" disabled={!!row.reason} checked={ids.includes(row.id)}
                  onChange={e => choose(e.target.checked ? [...ids, row.id] : ids.filter(id => id !== row.id))} />
                <span>
                  <b>{row.title}</b> · {row.count} câu
                  <small className="block text-slate-500">{row.id} · {topics.find(t => t.id === row.topicId)?.title}</small>
                  {row.reason && <small className="block text-amber-800">{row.reason}</small>}
                </span>
              </label>
              <Button size="sm" variant="outline" onClick={() => inspect(row.id)}>Kiểm tra đề</Button>
            </div>
          ))}
        </div>
        {keys > 0 && <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-1" checked={approveAI} onChange={e => setAI(e.target.checked)} />
          Tôi đã đối chiếu và đồng ý bật chấm bằng {keys} khóa AI. Các đáp án này vẫn mang nhãn AI.
        </label>}
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-1" disabled={!selected.length} checked={confirmed}
            onChange={e => confirm(e.target.checked)} />
          Tôi xác nhận các đề đã chọn đủ câu, đoạn văn, phương án, thời lượng phù hợp và có quyền sử dụng.
        </label>
        <Button onClick={activate} disabled={!selected.length || !confirmed || (keys > 0 && !approveAI) ||
          !Number.isInteger(duration) || duration < 1 || duration > 1440 || busy}>
          {busy ? 'Đang kích hoạt…' : 'Kích hoạt ' + selected.length + ' đề'}
        </Button>
      </fieldset>}
    </section>
  );
}
