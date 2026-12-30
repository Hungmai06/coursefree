'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  GraduationCap,
  Upload,
  Plus,
  Edit,
  Trash2,
  ArrowUp,
  ArrowDown,
  X,
  HelpCircle,
  CheckCircle2,
  FileJson,
  Eye,
  Volume2,
  Users,
  Award,
  BookOpen,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { useDialog } from '../ui/DialogProvider';

export function AdminEnglishTab() {
  const { showAlert, showConfirm } = useDialog();
  const [modules, setModules] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState('');
  const [importSummary, setImportSummary] = useState<any>(null);

  // Add/Edit Lesson Modal
  const [lessonModal, setLessonModal] = useState<{
    mode: 'add' | 'edit';
    id?: string;
    moduleId: string;
    title: string;
    objective: string;
    order: number;
    estimatedMinutes: number;
    durationMinutes: number;
    passPercent: number;
    isPublished: boolean;
    theorySummary?: string;
  } | null>(null);
  const [savingLesson, setSavingLesson] = useState(false);

  // Question & Audio Manager Modal
  const [activeLessonDetail, setActiveLessonDetail] = useState<any>(null);
  const [qScopeFilter, setQScopeFilter] = useState<'all' | 'practice' | 'exam'>('all');
  const [questionModal, setQuestionModal] = useState<{
    mode: 'add' | 'edit';
    id?: string;
    lessonId: string;
    scope: 'practice' | 'exam';
    number: number;
    type: 'single_choice' | 'fill_blank';
    prompt: string;
    points: number;
    optionsText: string;
    correctOptionId: string;
    acceptedAnswersText: string;
    explanation: string;
  } | null>(null);

  const loadData = async () => {
    try {
      setLoading(true);
      const [rRes, sRes] = await Promise.all([
        fetch('/api/english/roadmap', { cache: 'no-store' }),
        fetch('/api/admin/english/stats', { cache: 'no-store' }),
      ]);
      if (rRes.ok) {
        const data = await rRes.json();
        setModules(data.modules || []);
      }
      if (sRes.ok) {
        setStats(await sRes.json());
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const parseResponseSafe = async (res: Response, fallback: string) => {
    const raw = await res.text();
    let data: any = null;
    try {
      data = raw ? JSON.parse(raw) : null;
    } catch {
      data = null;
    }
    if (!res.ok) {
      throw new Error(
        data?.error ||
          (res.status >= 500
            ? `Lỗi máy chủ (${res.status}): Vui lòng kiểm tra container Backend hoặc thử nút "Import file trên server".`
            : `${fallback} (${res.status})`)
      );
    }
    return data;
  };

  const uploadFileInChunks = async (file: File, mode: 'full' | 'theory') => {
    const CHUNK_SIZE = 512 * 1024; // 512KB raw -> ~682KB base64 (< 1MB giới hạn mặc định của Nginx)
    const total = Math.max(1, Math.ceil(file.size / CHUNK_SIZE));
    const uploadId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    const bufferToBase64 = (buf: ArrayBuffer) => {
      const bytes = new Uint8Array(buf);
      let binary = '';
      const step = 0x8000;
      for (let i = 0; i < bytes.length; i += step) {
        binary += String.fromCharCode(...bytes.subarray(i, i + step));
      }
      return btoa(binary);
    };

    let lastData: any = null;
    for (let index = 0; index < total; index++) {
      const start = index * CHUNK_SIZE;
      const end = Math.min(file.size, start + CHUNK_SIZE);
      const sliceBuf = await file.slice(start, end).arrayBuffer();
      const chunk = bufferToBase64(sliceBuf);
      const pct = Math.round(((index + 1) / total) * 100);
      setImportProgress(
        index === total - 1
          ? `Đã tải lên 100% — Đang giải mã MP3 và lưu vào Database...`
          : `Đang tải file lên (${index + 1}/${total} • ${pct}%)...`
      );
      const res = await fetch('/api/admin/english/import-chunk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uploadId, index, total, chunk, mode }),
      });
      lastData = await parseResponseSafe(res, 'Import thất bại');
    }
    return lastData;
  };

  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.name.endsWith('.json')) {
      await showAlert({
        title: 'Sai định dạng file',
        message: 'Vui lòng chọn file .json hợp lệ.',
        variant: 'warning',
      });
      return;
    }

    setImporting(true);
    setImportSummary(null);
    setImportProgress('Đang chuẩn bị tải file JSON lên máy chủ...');
    try {
      const data = await uploadFileInChunks(file, 'full');
      setImportSummary(data.summary);
      loadData();
      await showAlert({
        title: 'Import thành công',
        message: `Đã import ${data.summary.modules} chủ đề, ${
          data.summary.lessonsCreated + data.summary.lessonsUpdated
        } bài học, ${data.summary.practiceQuestionsTotal} bài tập, ${
          data.summary.examTestsTotal
        } đề thi (${data.summary.examQuestionsTotal} câu), ${data.summary.audioSaved} file MP3 mới.`,
        variant: 'success',
      });
    } catch (e: any) {
      await showAlert({
        title: 'Lỗi Import JSON',
        message: e?.message || 'Không thể import file JSON.',
        variant: 'danger',
      });
    } finally {
      setImporting(false);
      setImportProgress('');
    }
  };

  const handleImportServerFile = async () => {
    setImporting(true);
    setImportSummary(null);
    setImportProgress('Đang đọc file lay-goc-tieng-anh-khoahocfree-v4-native.json trên server...');
    try {
      const res = await fetch('/api/admin/english/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ useServerFile: true }),
      });
      const data = await parseResponseSafe(res, 'Import thất bại');
      setImportSummary(data.summary);
      loadData();
      await showAlert({
        title: 'Import thành công',
        message: `Đã import ${data.summary.modules} chủ đề, ${
          data.summary.lessonsCreated + data.summary.lessonsUpdated
        } bài học, ${data.summary.practiceQuestionsTotal} bài tập, ${
          data.summary.examTestsTotal
        } đề thi.`,
        variant: 'success',
      });
    } catch (e: any) {
      await showAlert({
        title: 'Lỗi Import',
        message: e?.message || 'Không thể import từ file trên server.',
        variant: 'danger',
      });
    } finally {
      setImporting(false);
      setImportProgress('');
    }
  };

  const handleImportTheoryOnly = async (file?: File) => {
    setImporting(true);
    setImportSummary(null);
    setImportProgress('Đang cập nhật phần Lý thuyết V4.1 cho 48 bài học...');
    try {
      let data: any;
      if (file) {
        data = await uploadFileInChunks(file, 'theory');
      } else {
        const res = await fetch('/api/admin/english/import-theory', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ useServerFile: true }),
        });
        data = await parseResponseSafe(res, 'Cập nhật lý thuyết thất bại');
      }
      loadData();
      await showAlert({
        title: 'Cập nhật Lý thuyết V4.1 thành công',
        message: `Đã cập nhật lý thuyết cho ${data.summary.updatedLessons} bài học (giữ nguyên toàn bộ bài tập, đề thi, audio và lịch sử học tập).`,
        variant: 'success',
      });
    } catch (e: any) {
      await showAlert({
        title: 'Lỗi cập nhật Lý thuyết',
        message: e?.message || 'Không thể cập nhật lý thuyết V4.1.',
        variant: 'danger',
      });
    } finally {
      setImporting(false);
      setImportProgress('');
    }
  };

  const openEditLesson = async (l: any, moduleId: string) => {
    let theorySummary = '';
    try {
      const res = await fetch(`/api/admin/english/lessons/${l.id}`, { cache: 'no-store' });
      if (res.ok) {
        const detail = await res.json();
        theorySummary = detail.theory?.summary || '';
      }
    } catch {}
    setLessonModal({
      mode: 'edit',
      id: l.id,
      moduleId,
      title: l.title,
      objective: l.objective || '',
      order: l.order,
      estimatedMinutes: l.estimatedMinutes || 15,
      durationMinutes: l.durationMinutes || 10,
      passPercent: l.passPercent || 80,
      isPublished: l.isPublished !== false,
      theorySummary,
    });
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lessonModal) return;
    setSavingLesson(true);
    try {
      const url =
        lessonModal.mode === 'add'
          ? '/api/admin/english/lessons'
          : `/api/admin/english/lessons/${lessonModal.id}`;
      const method = lessonModal.mode === 'add' ? 'POST' : 'PUT';

      const bodyPayload: any = { ...lessonModal };
      if (lessonModal.mode === 'edit' && lessonModal.id && lessonModal.theorySummary !== undefined) {
        const dRes = await fetch(`/api/admin/english/lessons/${lessonModal.id}`);
        if (dRes.ok) {
          const detail = await dRes.json();
          bodyPayload.theory = { ...(detail.theory || {}), summary: lessonModal.theorySummary };
        }
      }

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyPayload),
      });
      if (res.ok) {
        setLessonModal(null);
        loadData();
      }
    } finally {
      setSavingLesson(false);
    }
  };

  const handleDeleteLesson = async (lessonId: string, title: string) => {
    const ok = await showConfirm({
      title: 'Xóa bài học',
      message: `Bạn có chắc chắn muốn xóa bài "${title}"?`,
      confirmText: 'Xóa bài',
      variant: 'danger',
    });
    if (!ok) return;
    const res = await fetch(`/api/admin/english/lessons/${lessonId}`, { method: 'DELETE' });
    if (res.ok) loadData();
  };

  const handleMoveLesson = async (modLessons: any[], index: number, dir: -1 | 1) => {
    const swapIdx = index + dir;
    if (swapIdx < 0 || swapIdx >= modLessons.length) return;
    const a = modLessons[index];
    const b = modLessons[swapIdx];
    await fetch('/api/admin/english/lessons/reorder', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: [
          { id: a.id, order: b.order },
          { id: b.id, order: a.order },
        ],
      }),
    });
    loadData();
  };

  const openQuestionsManager = async (lessonId: string) => {
    const res = await fetch(`/api/admin/english/lessons/${lessonId}`, { cache: 'no-store' });
    if (res.ok) {
      setQScopeFilter('all');
      setActiveLessonDetail(await res.json());
    }
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!questionModal) return;
    const options =
      questionModal.type === 'single_choice'
        ? questionModal.optionsText
            .split('\n')
            .map((line) => line.trim())
            .filter(Boolean)
            .map((line, i) => {
              const m = line.match(/^([A-Z])[\.\:]\s*(.+)$/i);
              if (m) return { id: m[1].toUpperCase(), text: m[2].trim() };
              return { id: String.fromCharCode(65 + i), text: line };
            })
        : undefined;

    const acceptedAnswers =
      questionModal.type === 'fill_blank'
        ? questionModal.acceptedAnswersText
            .split('|')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;

    const payload = {
      lessonId: questionModal.lessonId,
      scope: questionModal.scope,
      number: Number(questionModal.number) || 1,
      type: questionModal.type,
      prompt: questionModal.prompt,
      points: Number(questionModal.points) || 1,
      options,
      correctOptionId:
        questionModal.type === 'single_choice' ? questionModal.correctOptionId.trim() : null,
      acceptedAnswers,
      explanation: questionModal.explanation.trim() || null,
    };

    const url =
      questionModal.mode === 'add'
        ? '/api/admin/english/questions'
        : `/api/admin/english/questions/${questionModal.id}`;
    const method = questionModal.mode === 'add' ? 'POST' : 'PUT';
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const lid = questionModal.lessonId;
      setQuestionModal(null);
      openQuestionsManager(lid);
      loadData();
    }
  };

  const handleDeleteQuestion = async (qId: string, lessonId: string) => {
    const ok = await showConfirm({
      title: 'Xóa câu hỏi',
      message: 'Xóa câu hỏi này?',
      confirmText: 'Xóa',
      variant: 'danger',
    });
    if (!ok) return;
    const res = await fetch(`/api/admin/english/questions/${qId}`, { method: 'DELETE' });
    if (res.ok) {
      openQuestionsManager(lessonId);
      loadData();
    }
  };

  return (
    <div className="space-y-6">
      {/* Thống kê tiến độ & kết quả học tập */}
      {stats && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
            <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5 text-blue-600" /> Bài học &amp; Đề thi
            </p>
            <p className="text-lg font-bold text-slate-900 mt-1">
              {stats.totalLessons} bài • {stats.examTestsCount} đề
            </p>
            <p className="text-[11px] text-slate-400">
              {stats.practiceCount} bài tập • {stats.audioCount} audio
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
            <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-emerald-600" /> Học viên đang học
            </p>
            <p className="text-lg font-bold text-slate-900 mt-1">{stats.activeLearners}</p>
            <p className="text-[11px] text-slate-400">{stats.completedEntries} lượt hoàn thành bài</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
            <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <Award className="w-3.5 h-3.5 text-amber-600" /> Lượt thi online
            </p>
            <p className="text-lg font-bold text-slate-900 mt-1">{stats.totalAttempts}</p>
            <p className="text-[11px] text-slate-400">{stats.passedAttempts} lượt đạt yêu cầu</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
            <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
              <Volume2 className="w-3.5 h-3.5 text-indigo-600" /> Audio MP3 trên server
            </p>
            <p className="text-lg font-bold text-slate-900 mt-1">{stats.audioCount} file</p>
            <p className="text-[11px] text-slate-400">Đã giải mã lưu /uploads/english</p>
          </div>
        </div>
      )}

      {/* Import JSON Box */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-blue-600" />
              Import Khóa Học Lấy Gốc Tiếng Anh (v4-native JSON)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Giải mã Base64 thành MP3, giữ nguyên lịch sử học &amp; thi của học viên khi import lại, không tạo trùng lặp.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold cursor-pointer shadow-xs">
              <Upload className="w-3.5 h-3.5" />
              <span>{importing ? 'Đang import...' : 'Chọn file JSON & Import'}</span>
              <input
                type="file"
                accept=".json,application/json"
                disabled={importing}
                onChange={(e) => {
                  handleImportFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
            <Button
              variant="outline"
              size="sm"
              disabled={importing}
              onClick={handleImportServerFile}
              className="h-9 text-xs gap-1.5"
            >
              <FileJson className="w-3.5 h-3.5 text-blue-600" />
              Import file v4-native trên server
            </Button>
            <label className="inline-flex items-center gap-1.5 px-3.5 h-9 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold cursor-pointer has-[:disabled]:opacity-50 has-[:disabled]:cursor-not-allowed">
              <Upload className="w-3.5 h-3.5" />
              <span>Chỉ cập nhật Lý thuyết V4.1</span>
              <input
                type="file"
                accept=".json,application/json"
                disabled={importing || stats?.totalLessons === 0}
                onChange={(e) => {
                  handleImportTheoryOnly(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          </div>
        </div>

        {stats?.totalLessons === 0 && (
          <p className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-900">
            Chưa có bài Lấy gốc tiếng Anh. Dùng <strong>Chọn file JSON &amp; Import</strong> để nhập
            gói đầy đủ gồm bài học, bài tập và đề thi. Chế độ cập nhật lý thuyết chỉ sửa các bài đã có.
          </p>
        )}

        {importProgress && (
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800 font-medium">
            {importProgress}
          </div>
        )}

        {importSummary && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2 flex-wrap">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Import hoàn tất: <strong>{importSummary.modules}</strong> chủ đề •{' '}
              <strong>{importSummary.lessonsCreated}</strong> bài mới,{' '}
              <strong>{importSummary.lessonsUpdated}</strong> bài cập nhật •{' '}
              <strong>{importSummary.practiceQuestionsTotal}</strong> bài tập •{' '}
              <strong>{importSummary.examTestsTotal}</strong> đề thi (
              <strong>{importSummary.examQuestionsTotal}</strong> câu) •{' '}
              <strong>{importSummary.audioSaved}</strong> MP3 mới ({importSummary.assetsSkipped} file giữ nguyên).
            </span>
          </div>
        )}
      </div>

      {/* Chapters & Lessons List */}
      {loading ? (
        <div className="p-8 text-center text-xs text-slate-400">Đang tải lộ trình...</div>
      ) : (
        <div className="space-y-4">
          {modules.map((mod) => (
            <div key={mod.id} className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <h3 className="text-xs sm:text-sm font-bold text-slate-900">
                  Chủ đề {mod.order}: {mod.title} ({mod.lessons.length} bài)
                </h3>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() =>
                    setLessonModal({
                      mode: 'add',
                      moduleId: mod.id,
                      title: '',
                      objective: '',
                      order: mod.lessons.length + 1,
                      estimatedMinutes: 15,
                      durationMinutes: 10,
                      passPercent: 80,
                      isPublished: true,
                    })
                  }
                  className="h-7 text-xs gap-1"
                >
                  <Plus className="w-3 h-3 text-blue-600" /> Thêm bài
                </Button>
              </div>
              <div className="divide-y divide-slate-100">
                {mod.lessons.map((l: any, idx: number) => (
                  <div
                    key={l.id}
                    className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs hover:bg-slate-50"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="font-mono text-[11px] font-bold text-blue-600 w-12 shrink-0">
                        Bài {l.order}
                      </span>
                      <span className="font-medium text-slate-900 truncate">{l.title}</span>
                      {!l.isPublished && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold">
                          Nháp
                        </span>
                      )}
                      <span className="text-[11px] text-slate-400 shrink-0">
                        ({l.testsCount || 0} đề • {l.questionsCount} câu)
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleMoveLesson(mod.lessons, idx, -1)}
                        className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                        title="Đưa lên"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveLesson(mod.lessons, idx, 1)}
                        className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                        title="Đưa xuống"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <Link href={`/lay-goc-tieng-anh/${l.id}`} target="_blank">
                        <Button variant="ghost" size="sm" className="h-7 text-[11px] gap-1" title="Xem trước">
                          <Eye className="w-3 h-3 text-slate-600" /> Xem
                        </Button>
                      </Link>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openQuestionsManager(l.id)}
                        className="h-7 text-[11px] gap-1"
                      >
                        <HelpCircle className="w-3 h-3 text-blue-600" /> Câu hỏi &amp; Audio
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => openEditLesson(l, mod.id)}
                        className="h-7 text-[11px] gap-1"
                      >
                        <Edit className="w-3 h-3" /> Sửa
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteLesson(l.id, l.title)}
                        className="h-7 text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Thêm / Sửa Bài Học */}
      {lessonModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 relative space-y-4 shadow-2xl">
            <button
              type="button"
              onClick={() => setLessonModal(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-base font-bold text-slate-900">
              {lessonModal.mode === 'add' ? 'Thêm Bài Học Mới' : 'Chỉnh Sửa Bài Học'}
            </h3>
            <form onSubmit={handleSaveLesson} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tên bài học</label>
                <input
                  type="text"
                  required
                  value={lessonModal.title}
                  onChange={(e) => setLessonModal({ ...lessonModal, title: e.target.value })}
                  className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg px-3"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mục tiêu bài học</label>
                <textarea
                  rows={2}
                  value={lessonModal.objective}
                  onChange={(e) => setLessonModal({ ...lessonModal, objective: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5"
                />
              </div>
              {lessonModal.mode === 'edit' && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Tóm tắt Lý thuyết trọng tâm
                  </label>
                  <textarea
                    rows={3}
                    value={lessonModal.theorySummary || ''}
                    onChange={(e) =>
                      setLessonModal({ ...lessonModal, theorySummary: e.target.value })
                    }
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5"
                  />
                </div>
              )}
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Thứ tự</label>
                  <input
                    type="number"
                    value={lessonModal.order}
                    onChange={(e) =>
                      setLessonModal({ ...lessonModal, order: Number(e.target.value) })
                    }
                    className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg px-2.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Thời gian thi (p)</label>
                  <input
                    type="number"
                    value={lessonModal.durationMinutes}
                    onChange={(e) =>
                      setLessonModal({ ...lessonModal, durationMinutes: Number(e.target.value) })
                    }
                    className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg px-2.5"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Điểm đạt (%)</label>
                  <input
                    type="number"
                    value={lessonModal.passPercent}
                    onChange={(e) =>
                      setLessonModal({ ...lessonModal, passPercent: Number(e.target.value) })
                    }
                    className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg px-2.5"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={lessonModal.isPublished}
                  onChange={(e) =>
                    setLessonModal({ ...lessonModal, isPublished: e.target.checked })
                  }
                />
                <span>Xuất bản (hiển thị cho học viên)</span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setLessonModal(null)}>
                  Hủy
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={savingLesson}>
                  {savingLesson ? 'Đang lưu...' : 'Lưu'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Quản lý Câu Hỏi & Audio */}
      {activeLessonDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-4xl max-h-[88vh] flex flex-col shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {activeLessonDetail.title} ({activeLessonDetail.questions?.length || 0} câu)
                </h3>
                <div className="flex items-center gap-1.5 mt-2">
                  {(['all', 'practice', 'exam'] as const).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setQScopeFilter(sc)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                        qScopeFilter === sc
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {sc === 'all' ? 'Tất cả' : sc === 'practice' ? 'Bài tập' : 'Thi online'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() =>
                    setQuestionModal({
                      mode: 'add',
                      lessonId: activeLessonDetail.id,
                      scope: qScopeFilter === 'practice' ? 'practice' : 'exam',
                      number: (activeLessonDetail.questions?.length || 0) + 1,
                      type: 'single_choice',
                      prompt: '',
                      points: 1,
                      optionsText: 'A. \nB. \nC. \nD. ',
                      correctOptionId: 'A',
                      acceptedAnswersText: '',
                      explanation: '',
                    })
                  }
                  className="h-8 text-xs gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm câu hỏi
                </Button>
                <button
                  type="button"
                  onClick={() => setActiveLessonDetail(null)}
                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {Array.isArray(activeLessonDetail.assets) &&
                activeLessonDetail.assets.length > 0 && (
                  <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2">
                    <p className="text-xs font-bold text-blue-900">
                      Audio trong bài ({activeLessonDetail.assets.length} file MP3):
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {activeLessonDetail.assets.map((a: any) => (
                        <div key={a.id} className="bg-white border border-blue-100 rounded-lg p-2 space-y-1">
                          <p className="text-[11px] font-mono text-slate-600 truncate">{a.id}</p>
                          <audio controls preload="none" src={a.relativeUrl} className="w-full h-7" />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {(activeLessonDetail.questions || [])
                .filter((q: any) => (qScopeFilter === 'all' ? true : q.scope === qScopeFilter))
                .map((q: any) => (
                  <div
                    key={q.id}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50 text-xs flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="font-semibold text-slate-900">
                        <span className="font-mono text-blue-600 mr-1.5">#{q.number}</span>
                        <span className="px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] mr-1.5">
                          {q.scope === 'practice' ? 'Bài tập' : 'Thi online'}
                        </span>
                        {q.prompt}
                      </p>
                      <p className="text-[11px] text-emerald-700">
                        Đáp án: <strong>{q.correctOptionId || q.acceptedAnswers?.join(' | ')}</strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setQuestionModal({
                            mode: 'edit',
                            id: q.id,
                            lessonId: activeLessonDetail.id,
                            scope: q.scope === 'practice' ? 'practice' : 'exam',
                            number: q.number,
                            type: q.type,
                            prompt: q.prompt,
                            points: q.points || 1,
                            optionsText: (q.options || [])
                              .map((o: any) => `${o.id}. ${o.text}`)
                              .join('\n'),
                            correctOptionId: q.correctOptionId || '',
                            acceptedAnswersText: (q.acceptedAnswers || []).join(' | '),
                            explanation: q.explanation || '',
                          })
                        }
                        className="h-7 text-[11px]"
                      >
                        Sửa
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteQuestion(q.id, activeLessonDetail.id)}
                        className="h-7 text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal Thêm / Sửa Câu Hỏi */}
      {questionModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg p-6 relative space-y-4 shadow-2xl">
            <button
              type="button"
              onClick={() => setQuestionModal(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-base font-bold text-slate-900">
              {questionModal.mode === 'add' ? 'Thêm Câu Hỏi' : 'Sửa Câu Hỏi'}
            </h3>
            <form onSubmit={handleSaveQuestion} className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={questionModal.scope}
                  onChange={(e) =>
                    setQuestionModal({ ...questionModal, scope: e.target.value as any })
                  }
                  className="h-9 bg-slate-50 border border-slate-200 rounded-lg px-2.5"
                >
                  <option value="practice">Bài tập</option>
                  <option value="exam">Thi online</option>
                </select>
                <select
                  value={questionModal.type}
                  onChange={(e) =>
                    setQuestionModal({ ...questionModal, type: e.target.value as any })
                  }
                  className="h-9 bg-slate-50 border border-slate-200 rounded-lg px-2.5"
                >
                  <option value="single_choice">Trắc nghiệm</option>
                  <option value="fill_blank">Điền từ</option>
                </select>
                <input
                  type="number"
                  value={questionModal.number}
                  onChange={(e) =>
                    setQuestionModal({ ...questionModal, number: Number(e.target.value) })
                  }
                  placeholder="Thứ tự"
                  className="h-9 bg-slate-50 border border-slate-200 rounded-lg px-2.5"
                />
              </div>
              <textarea
                rows={2}
                required
                value={questionModal.prompt}
                onChange={(e) => setQuestionModal({ ...questionModal, prompt: e.target.value })}
                placeholder="Nội dung câu hỏi..."
                className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5"
              />
              {questionModal.type === 'single_choice' ? (
                <>
                  <textarea
                    rows={4}
                    value={questionModal.optionsText}
                    onChange={(e) =>
                      setQuestionModal({ ...questionModal, optionsText: e.target.value })
                    }
                    placeholder="Mỗi dòng 1 lựa chọn (VD: A. Option 1)"
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5 font-mono"
                  />
                  <input
                    type="text"
                    value={questionModal.correctOptionId}
                    onChange={(e) =>
                      setQuestionModal({ ...questionModal, correctOptionId: e.target.value })
                    }
                    placeholder="Đáp án đúng (VD: A)"
                    className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg px-3"
                  />
                </>
              ) : (
                <input
                  type="text"
                  value={questionModal.acceptedAnswersText}
                  onChange={(e) =>
                    setQuestionModal({ ...questionModal, acceptedAnswersText: e.target.value })
                  }
                  placeholder="Các đáp án chấp nhận, cách nhau bởi dấu | (VD: am | 'm)"
                  className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg px-3"
                />
              )}
              <textarea
                rows={2}
                value={questionModal.explanation}
                onChange={(e) => setQuestionModal({ ...questionModal, explanation: e.target.value })}
                placeholder="Giải thích đáp án..."
                className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5"
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setQuestionModal(null)}>
                  Hủy
                </Button>
                <Button type="submit" variant="primary" size="sm">
                  Lưu câu hỏi
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
