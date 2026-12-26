'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ChevronLeft,
  ChevronRight,
  BookOpen,
  PenTool,
  Award,
  CheckCircle2,
  XCircle,
  Volume2,
  Clock,
  RotateCcw,
  Send,
  AlertCircle,
  Lightbulb,
  AlertTriangle,
  Table as TableIcon,
  FileText,
  Trophy,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/Button';

type TabId = 'theory' | 'practice' | 'exam';

function renderHighlightedTheoryLine(text: string) {
  const raw = String(text || '');
  // Tách phần nhãn đầu dòng trước dấu ":" (VD: "Khẳng định:", "Phủ định:", "Rút gọn:", "Ví dụ:")
  const colonIdx = raw.indexOf(':');
  let prefix = '';
  let rest = raw;
  if (colonIdx > 0 && colonIdx <= 28) {
    prefix = raw.slice(0, colonIdx + 1);
    rest = raw.slice(colonIdx + 1);
  }

  // In đậm công thức chứa "+", "→", hoặc cụm trong **...**
  const renderFormulaTokens = (str: string) => {
    const parts = str.split(/(\*\*[^*]+\*\*|(?:[A-Za-zÀ-ỹ0-9/()'’]+\s*(?:\+|→)\s*)+[A-Za-zÀ-ỹ0-9/()'’\s]+?(?=[.;,(]|$))/g);
    return parts.map((part, idx) => {
      if (!part) return null;
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={idx} className="font-bold text-slate-900">
            {part.slice(2, -2)}
          </strong>
        );
      }
      if (part.includes('+') || part.includes('→')) {
        return (
          <strong
            key={idx}
            className="font-semibold text-blue-800 bg-blue-50/80 px-1.5 py-0.5 rounded"
          >
            {part.trim()}
          </strong>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  return (
    <>
      {prefix && <strong className="font-bold text-slate-900 mr-1">{prefix}</strong>}
      {renderFormulaTokens(rest)}
    </>
  );
}

export default function EnglishLessonDetailPage() {
  const params = useParams();
  const lessonId = params.lessonId as string;
  const { user } = useAuth();

  const [lesson, setLesson] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>('theory');
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});

  // Tab 2: Practice state
  const [practiceAnswers, setPracticeAnswers] = useState<Record<string, string>>({});
  const [practiceResults, setPracticeResults] = useState<Record<string, any>>({});
  const [groupTranscripts, setGroupTranscripts] = useState<Record<string, string>>({});

  // Tab 3: Exam state (2 independent tests)
  const [selectedTestId, setSelectedTestId] = useState<string>('');
  const [examAnswers, setExamAnswers] = useState<Record<string, string>>({});
  const [examResult, setExamResult] = useState<any>(null);
  const [submittingExam, setSubmittingExam] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(600);
  const [savingProgress, setSavingProgress] = useState(false);

  useEffect(() => {
    if (typeof window !== 'undefined' && lessonId) {
      localStorage.setItem('english_last_lesson', lessonId);
    }
  }, [lessonId]);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const res = await fetch(`/api/english/lessons/${lessonId}`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          setLesson(data);
          const firstTest = data.exam?.tests?.[0];
          const initTestId = firstTest?.id || '';
          setSelectedTestId(initTestId);
          setSecondsLeft((firstTest?.durationMinutes || data.exam?.durationMinutes || 10) * 60);

          // Khôi phục đáp án đã tự động lưu từ localStorage hoặc DB
          let restored: Record<string, string> = data.progress?.lastAnswers || {};
          if (typeof window !== 'undefined' && initTestId) {
            const draft = localStorage.getItem(`english_exam_draft_${lessonId}_${initTestId}`);
            if (draft) {
              try {
                restored = JSON.parse(draft);
              } catch {}
            }
          }
          setExamAnswers(restored);
          setExamResult(null);
          setPracticeAnswers({});
          setPracticeResults({});
          setGroupTranscripts({});
          setExpandedSections({});
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [lessonId, user?.id]);

  const activeTest = useMemo(() => {
    const tests = lesson?.exam?.tests || [];
    return tests.find((t: any) => t.id === selectedTestId) || tests[0] || null;
  }, [lesson, selectedTestId]);

  // Countdown timer when on Exam tab & not yet submitted
  useEffect(() => {
    if (activeTab !== 'exam' || examResult || secondsLeft <= 0) return;
    const t = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => clearInterval(t);
  }, [activeTab, examResult, secondsLeft]);

  // Auto-save exam answers locally & debounced to backend
  useEffect(() => {
    if (!lessonId || !selectedTestId || examResult) return;
    if (typeof window !== 'undefined') {
      localStorage.setItem(
        `english_exam_draft_${lessonId}_${selectedTestId}`,
        JSON.stringify(examAnswers)
      );
    }
    if (!user || Object.keys(examAnswers).length === 0) return;
    const timer = setTimeout(() => {
      fetch(`/api/english/lessons/${lessonId}/progress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lastAnswers: examAnswers }),
      }).catch(() => {});
    }, 1500);
    return () => clearTimeout(timer);
  }, [examAnswers, lessonId, selectedTestId, examResult, user]);

  const handleSelectTest = (test: any) => {
    setSelectedTestId(test.id);
    setExamResult(null);
    setSecondsLeft((test.durationMinutes || 10) * 60);
    if (typeof window !== 'undefined') {
      const draft = localStorage.getItem(`english_exam_draft_${lessonId}_${test.id}`);
      if (draft) {
        try {
          setExamAnswers(JSON.parse(draft));
          return;
        } catch {}
      }
    }
    setExamAnswers({});
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleMarkProgress = async (field: 'theoryDone' | 'practiceDone') => {
    if (!user) return;
    setSavingProgress(true);
    try {
      const res = await fetch(`/api/english/lessons/${lessonId}/progress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [field]: true }),
      });
      if (res.ok) {
        setLesson((prev: any) =>
          prev ? { ...prev, progress: { ...(prev.progress || {}), [field]: true } } : prev
        );
      }
    } finally {
      setSavingProgress(false);
    }
  };

  const handlePracticeCheck = async (questionId: string, groupId?: string) => {
    const answer = practiceAnswers[questionId] || '';
    const res = await fetch(`/api/english/lessons/${lessonId}/practice-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questionId, answer }),
    });
    if (res.ok) {
      const data = await res.json();
      setPracticeResults((prev) => ({ ...prev, [questionId]: data }));
      if (data.transcript && groupId) {
        setGroupTranscripts((prev) => ({ ...prev, [groupId]: data.transcript }));
      }
    }
  };

  const handleRetryPracticeQuestion = (questionId: string) => {
    setPracticeResults((prev) => {
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
    setPracticeAnswers((prev) => {
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
  };

  const handleSubmitExam = async () => {
    setSubmittingExam(true);
    try {
      const res = await fetch(`/api/english/lessons/${lessonId}/submit-exam`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ testId: activeTest?.id, answers: examAnswers }),
      });
      if (res.ok) {
        const data = await res.json();
        setExamResult(data);
        if (typeof window !== 'undefined' && activeTest?.id) {
          localStorage.removeItem(`english_exam_draft_${lessonId}_${activeTest.id}`);
        }
        setLesson((prev: any) =>
          prev
            ? {
                ...prev,
                progress: {
                  ...(prev.progress || {}),
                  examScore: data.scorePercent,
                  bestExamScore: data.bestExamScore,
                  examPassed: prev.progress?.examPassed || data.passed,
                },
              }
            : prev
        );
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } finally {
      setSubmittingExam(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 max-w-5xl mx-auto space-y-4">
        <div className="h-24 bg-white border border-slate-200 rounded-2xl animate-pulse" />
        <div className="h-96 bg-white border border-slate-200 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (!lesson) {
    return (
      <div className="p-8 max-w-xl mx-auto my-12 bg-white border border-slate-200 rounded-2xl text-center space-y-3">
        <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">Không tìm thấy bài học</h2>
        <Link href="/lay-goc-tieng-anh">
          <Button variant="primary" size="sm">Quay lại lộ trình</Button>
        </Link>
      </div>
    );
  }

  // Lọc câu hỏi & nhóm thuộc đề thi đang chọn
  const activeTestQuestionIdSet = new Set<string>(activeTest?.questionIds || []);
  const activeExamQuestions = (lesson.exam?.questions || []).filter((q: any) =>
    activeTestQuestionIdSet.size > 0 ? activeTestQuestionIdSet.has(q.id) : true
  );
  const activeExamGroups = (lesson.exam?.groups || []).filter((g: any) =>
    activeExamQuestions.some((q: any) => q.groupId === g.id)
  );

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto space-y-5 animate-in fade-in duration-150">
      {/* Top Bar */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/lay-goc-tieng-anh"
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-blue-600"
          >
            <ChevronLeft className="w-4 h-4" />
            Lộ trình Lấy gốc tiếng Anh
          </Link>

          <div className="flex items-center gap-2">
            {lesson.prevLesson && (
              <Link href={`/lay-goc-tieng-anh/${lesson.prevLesson.id}`}>
                <Button variant="outline" size="sm" className="h-7 text-xs gap-1">
                  <ChevronLeft className="w-3.5 h-3.5" /> Bài trước
                </Button>
              </Link>
            )}
            {lesson.nextLesson && (
              <Link href={`/lay-goc-tieng-anh/${lesson.nextLesson.id}`}>
                <Button variant="outline" size="sm" className="h-7 text-xs gap-1">
                  Bài sau <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </Link>
            )}
          </div>
        </div>

        <div>
          <p className="text-[11px] font-mono font-semibold text-blue-600 uppercase">
            {lesson.moduleTitle} • Bài {lesson.order}
          </p>
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">{lesson.title}</h1>
          {lesson.objective && <p className="text-xs text-slate-600 mt-1">{lesson.objective}</p>}
        </div>

        {/* 3 Tabs */}
        <div className="flex items-center gap-2 pt-2 border-t border-slate-100 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('theory')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer shrink-0 ${
              activeTab === 'theory'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            1. Lý thuyết
            {lesson.progress?.theoryDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('practice')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer shrink-0 ${
              activeTab === 'practice'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" />
            2. Bài tập ({lesson.practice?.questions?.length || 0})
            {lesson.progress?.practiceDone && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('exam')}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer shrink-0 ${
              activeTab === 'exam'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Award className="w-3.5 h-3.5" />
            3. Thi online ({lesson.exam?.tests?.length || 0} đề)
            {lesson.progress?.examPassed && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />}
          </button>
        </div>
      </div>

      {/* ========================================== */}
      {/* TAB 1: LÝ THUYẾT (NATIVE SECTIONS)         */}
      {/* ========================================== */}
      {activeTab === 'theory' && (
        <div className="space-y-4">
          {(lesson.theory?.learningGoal || lesson.theory?.summary) && (
            <div className="bg-blue-50/70 border border-blue-200 rounded-2xl p-5 space-y-2">
              {lesson.theory.learningGoal && (
                <p className="text-xs sm:text-sm font-bold text-blue-900">
                  Mục tiêu: {lesson.theory.learningGoal}
                </p>
              )}
              {lesson.theory.summary && (
                <p className="text-xs sm:text-sm text-blue-800 leading-relaxed">
                  {lesson.theory.summary}
                </p>
              )}
            </div>
          )}

          {(lesson.theory?.sections || []).map((sec: any, idx: number) => {
            const secKey = sec.id || `sec-${idx}`;
            const isMistakes = sec.id === 'mistakes' || /lỗi thường gặp/i.test(sec.title || '');
            const isTable = sec.type === 'table';
            const isVocab = sec.type === 'vocabulary';
            const isExamples = sec.type === 'bilingual_examples';

            const isExpanded = isTable ? true : (expandedSections[secKey] ?? !sec.initiallyCollapsed);

            return (
              <div
                key={secKey}
                className={`border rounded-2xl p-5 shadow-xs space-y-3 ${
                  isMistakes
                    ? 'bg-amber-50/50 border-amber-200'
                    : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-100">
                  <h2
                    className={`text-sm sm:text-base font-bold flex items-center gap-2 ${
                      isMistakes ? 'text-amber-900' : 'text-slate-900'
                    }`}
                  >
                    {isMistakes ? (
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    ) : isTable ? (
                      <TableIcon className="w-4 h-4 text-blue-600 shrink-0" />
                    ) : (
                      <Lightbulb className="w-4 h-4 text-blue-600 shrink-0" />
                    )}
                    {sec.title}
                  </h2>
                  {sec.collapsible && !isTable && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedSections((p) => ({ ...p, [secKey]: !isExpanded }))
                      }
                      className="text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                    >
                      {isExpanded ? 'Thu gọn' : 'Xem chi tiết'}
                    </button>
                  )}
                </div>

                {isExpanded && (
                  <>
                    {/* Rules / Formulas / Common Mistakes — không đánh số tự động, mỗi item 1 dòng riêng */}
                    {sec.type === 'rules' && Array.isArray(sec.items) && (
                      <div className="space-y-2.5">
                        {sec.items.map((item: string, iIdx: number) => (
                          <p
                            key={iIdx}
                            className={`text-xs sm:text-sm leading-relaxed pl-3 border-l-2 ${
                              isMistakes
                                ? 'text-amber-950 border-amber-400'
                                : 'text-slate-700 border-blue-300'
                            }`}
                          >
                            {renderHighlightedTheoryLine(item)}
                          </p>
                        ))}
                      </div>
                    )}

                    {/* Bilingual Examples */}
                    {isExamples && Array.isArray(sec.items) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {sec.items.map((ex: any, eIdx: number) => (
                          <div
                            key={eIdx}
                            className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1"
                          >
                            <p className="text-xs sm:text-sm font-semibold text-slate-900">
                              {ex.english}
                            </p>
                            <p className="text-xs text-slate-600">{ex.vietnamese}</p>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Vocabulary */}
                    {isVocab && Array.isArray(sec.items) && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                        {sec.items.map((v: any, vIdx: number) => (
                          <div
                            key={vIdx}
                            className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2"
                          >
                            <div>
                              <span className="text-xs sm:text-sm font-bold text-blue-700">
                                {v.english}
                              </span>
                              {v.ipa && (
                                <span className="text-[11px] font-mono text-slate-400 ml-1.5">
                                  {v.ipa}
                                </span>
                              )}
                            </div>
                            <span className="text-xs text-slate-600 text-right">{v.vietnamese}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Reference Table */}
                    {isTable && Array.isArray(sec.rows) && (
                      <div className="overflow-x-auto border border-slate-200 rounded-xl">
                        <table className="w-full text-xs sm:text-sm text-left">
                          {Array.isArray(sec.columns) && (
                            <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                              <tr>
                                {sec.columns.map((col: string, cIdx: number) => (
                                  <th key={cIdx} className="px-3.5 py-2.5 font-semibold">
                                    {col}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                          )}
                          <tbody className="divide-y divide-slate-100">
                            {sec.rows.map((row: any[], rIdx: number) => (
                              <tr key={rIdx} className="hover:bg-slate-50/60">
                                {row.map((cell: any, cIdx: number) => (
                                  <td key={cIdx} className="px-3.5 py-2 text-slate-700">
                                    {String(cell ?? '')}
                                  </td>
                                ))}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4">
            {user ? (
              <Button
                variant={lesson.progress?.theoryDone ? 'secondary' : 'primary'}
                size="sm"
                disabled={savingProgress}
                onClick={() => handleMarkProgress('theoryDone')}
                className="gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                {lesson.progress?.theoryDone ? 'Đã hoàn thành Lý thuyết' : 'Đánh dấu đã học xong Lý thuyết'}
              </Button>
            ) : (
              <span className="text-xs text-slate-500">Đăng nhập để lưu tiến độ học tập.</span>
            )}
            <Button variant="outline" size="sm" onClick={() => setActiveTab('practice')} className="gap-1">
              Làm Bài tập thực hành <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* TAB 2: BÀI TẬP                             */}
      {/* ========================================== */}
      {activeTab === 'practice' && (
        <div className="space-y-5">
          {(lesson.practice?.groups || []).map((grp: any) => {
            const grpQuestions = (lesson.practice?.questions || []).filter(
              (q: any) => q.groupId === grp.id
            );
            const transcript = groupTranscripts[grp.id];

            return (
              <div
                key={grp.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs"
              >
                <div className="border-b border-slate-100 pb-3 space-y-2">
                  <h2 className="text-sm font-bold text-blue-700">
                    {grp.title || `Phần ${grp.order}`}
                  </h2>
                  {grp.instruction && <p className="text-xs text-slate-600">{grp.instruction}</p>}

                  {grp.audioUrl && (
                    <div className="flex items-center gap-2.5 bg-blue-50 border border-blue-200 rounded-xl p-3">
                      <Volume2 className="w-4 h-4 text-blue-600 shrink-0" />
                      <audio controls preload="none" src={grp.audioUrl} className="w-full h-8" />
                    </div>
                  )}

                  {transcript && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                      <p className="font-bold text-slate-900 flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-blue-600" />
                        Transcript bài nghe:
                      </p>
                      <p className="whitespace-pre-wrap leading-relaxed">{transcript}</p>
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  {grpQuestions.map((q: any) => {
                    const res = practiceResults[q.id];
                    const isSelfReview = q.type === 'self_review';

                    return (
                      <div
                        key={q.id}
                        className={`p-4 rounded-xl border space-y-2.5 transition-colors ${
                          res
                            ? res.isCorrect
                              ? 'bg-emerald-50/50 border-emerald-200'
                              : 'bg-rose-50/50 border-rose-200'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <p className="text-xs sm:text-sm font-medium text-slate-900">
                          <span className="font-mono font-bold text-blue-600 mr-1.5">
                            Câu {q.number}:
                          </span>
                          {q.prompt}
                        </p>

                        {isSelfReview ? (
                          <div className="space-y-2">
                            {Array.isArray(q.rubric) && q.rubric.length > 0 && (
                              <div className="text-xs text-slate-600 bg-white border border-slate-200 rounded-lg p-2.5">
                                <span className="font-semibold text-slate-800">Tiêu chí tự đánh giá:</span>
                                <ul className="list-disc pl-4 mt-1 space-y-0.5">
                                  {q.rubric.map((r: any, rIdx: number) => (
                                    <li key={rIdx}>
                                      {r.criterion} ({r.points} điểm)
                                    </li>
                                  ))}
                                </ul>
                              </div>
                            )}
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handlePracticeCheck(q.id, grp.id)}
                              className="h-7 text-xs"
                            >
                              Xem đáp án mẫu &amp; Tự đánh giá
                            </Button>
                            {res?.modelAnswer && (
                              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 space-y-1">
                                <p className="font-bold">Đáp án mẫu:</p>
                                <p>{res.modelAnswer}</p>
                              </div>
                            )}
                          </div>
                        ) : q.type === 'single_choice' && Array.isArray(q.options) ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {q.options.map((opt: any) => {
                              const isSelected = practiceAnswers[q.id] === opt.id;
                              const isRightOpt = res?.correctOptionId === opt.id;
                              return (
                                <label
                                  key={opt.id}
                                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                                    res
                                      ? isRightOpt
                                        ? 'bg-emerald-100 border-emerald-500 text-emerald-900 font-semibold'
                                        : isSelected && !res.isCorrect
                                        ? 'bg-rose-100 border-rose-500 text-rose-900 font-semibold'
                                        : 'bg-white border-slate-200 text-slate-600'
                                      : isSelected
                                      ? 'bg-blue-50 border-blue-500 text-blue-800 font-semibold'
                                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  <input
                                    type="radio"
                                    disabled={Boolean(res)}
                                    name={`prac-${q.id}`}
                                    checked={isSelected}
                                    onChange={() =>
                                      setPracticeAnswers((p) => ({ ...p, [q.id]: opt.id }))
                                    }
                                  />
                                  <span>
                                    <strong>{opt.id}.</strong> {opt.text}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        ) : (
                          <input
                            type="text"
                            disabled={Boolean(res)}
                            value={practiceAnswers[q.id] || ''}
                            onChange={(e) =>
                              setPracticeAnswers((p) => ({ ...p, [q.id]: e.target.value }))
                            }
                            placeholder="Nhập đáp án của bạn..."
                            className="w-full sm:w-96 h-9 bg-white border border-slate-200 rounded-lg px-3 text-xs outline-none focus:border-blue-500 disabled:bg-slate-100"
                          />
                        )}

                        {!isSelfReview && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {!res ? (
                              <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => handlePracticeCheck(q.id, grp.id)}
                                className="h-7 text-xs"
                              >
                                Kiểm tra
                              </Button>
                            ) : (
                              <>
                                <span
                                  className={`inline-flex items-center gap-1 text-xs font-bold ${
                                    res.isCorrect ? 'text-emerald-700' : 'text-rose-700'
                                  }`}
                                >
                                  {res.isCorrect ? (
                                    <>
                                      <CheckCircle2 className="w-3.5 h-3.5" /> Chính xác!
                                    </>
                                  ) : (
                                    <>
                                      <XCircle className="w-3.5 h-3.5" /> Chưa đúng (Đáp án:{' '}
                                      {res.correctOptionId || res.acceptedAnswers?.join(' / ')})
                                    </>
                                  )}
                                </span>
                                {!res.isCorrect && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleRetryPracticeQuestion(q.id)}
                                    className="h-7 text-[11px] gap-1"
                                  >
                                    <RotateCcw className="w-3 h-3" /> Làm lại câu này
                                  </Button>
                                )}
                              </>
                            )}
                          </div>
                        )}

                        {/* Giải thích tại sao đúng & tại sao các phương án khác sai */}
                        {res && !isSelfReview && (
                          <div className="bg-white border border-slate-200 rounded-lg p-3 text-xs space-y-1.5">
                            {res.explanation && (
                              <p className="text-slate-800">
                                <strong>Giải thích:</strong> {res.explanation}
                              </p>
                            )}
                            {res.optionFeedback && Object.keys(res.optionFeedback).length > 0 && (
                              <div className="pt-1 border-t border-slate-100 space-y-1">
                                <p className="font-semibold text-slate-600">Chi tiết từng lựa chọn:</p>
                                {Object.entries(res.optionFeedback).map(([optId, fb]: [string, any]) => (
                                  <p
                                    key={optId}
                                    className={
                                      optId === res.correctOptionId
                                        ? 'text-emerald-700'
                                        : 'text-slate-600'
                                    }
                                  >
                                    <strong>{optId}:</strong> {fb}
                                  </p>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4">
            {user ? (
              <Button
                variant={lesson.progress?.practiceDone ? 'secondary' : 'primary'}
                size="sm"
                disabled={savingProgress}
                onClick={() => handleMarkProgress('practiceDone')}
                className="gap-1.5"
              >
                <CheckCircle2 className="w-4 h-4" />
                {lesson.progress?.practiceDone ? 'Đã hoàn thành Bài tập' : 'Đánh dấu xong Bài tập'}
              </Button>
            ) : (
              <span className="text-xs text-slate-500">Đăng nhập để lưu tiến độ học tập.</span>
            )}
            <Button variant="primary" size="sm" onClick={() => setActiveTab('exam')} className="gap-1">
              Sang tab Thi online <ChevronRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      )}

      {/* ========================================== */}
      {/* TAB 3: THI ONLINE (2 ĐỀ ĐỘC LẬP / 10 CÂU)  */}
      {/* ========================================== */}
      {activeTab === 'exam' && (
        <div className="space-y-5">
          {/* Chọn Đề 1 / Đề 2 + Điểm cao nhất */}
          <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
            <div className="flex items-center gap-2 flex-wrap">
              {(lesson.exam?.tests || []).map((t: any) => {
                const isActive = activeTest?.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => handleSelectTest(t)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                      isActive
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {t.title} ({t.questionIds?.length || 10} câu • {t.durationMinutes}p)
                  </button>
                );
              })}
            </div>

            {lesson.progress?.bestExamScore !== null &&
              lesson.progress?.bestExamScore !== undefined && (
                <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold">
                  <Trophy className="w-3.5 h-3.5 text-amber-600" />
                  Điểm cao nhất: <strong>{lesson.progress.bestExamScore}%</strong>
                </div>
              )}
          </div>

          {/* Kết quả hoặc Thanh đếm ngược + Nộp bài */}
          {examResult ? (
            <div
              className={`rounded-2xl p-5 border shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                examResult.passed
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <div className="space-y-1">
                <p className="text-xs font-mono font-bold uppercase">
                  {examResult.passed ? 'CHÚC MỪNG! BẠN ĐÃ ĐẠT YÊU CẦU' : 'CHƯA ĐẠT MỨC ĐIỂM QUA MÔN'}
                </p>
                <h2 className="text-xl font-bold">
                  Điểm số: {examResult.scorePercent}% ({examResult.earnedPoints}/{examResult.maxPoints} điểm)
                </h2>
                <p className="text-xs opacity-80">
                  Mức đạt: {examResult.passPercent}% • Điểm cao nhất: {examResult.bestExamScore}% •{' '}
                  {examResult.savedToProfile ? 'Đã lưu lịch sử thi.' : 'Đăng nhập để lưu lịch sử thi.'}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setExamResult(null);
                  setExamAnswers({});
                  setSecondsLeft((activeTest?.durationMinutes || 10) * 60);
                }}
                className="gap-1.5 shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Làm lại đề này
              </Button>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs sticky top-20 z-20">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs">
                  <span className="font-bold text-slate-900">{activeTest?.title || lesson.exam?.title}</span>
                  <span className="text-slate-500 ml-2">
                    ({activeExamQuestions.filter((q: any) => Boolean(examAnswers[q.id])).length}/{activeExamQuestions.length} câu đã làm • Tự động lưu)
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-slate-100 font-mono text-xs font-bold text-slate-800">
                    <Clock className="w-3.5 h-3.5 text-blue-600" />
                    {formatTimer(secondsLeft)}
                  </span>
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={submittingExam}
                    onClick={handleSubmitExam}
                    className="gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {submittingExam ? 'Đang chấm...' : 'Nộp bài'}
                  </Button>
                </div>
              </div>

              {/* Danh sách số câu hỏi */}
              <div className="flex flex-wrap gap-1.5">
                {activeExamQuestions.map((q: any, idx: number) => {
                  const answered = Boolean(examAnswers[q.id]);
                  return (
                    <a
                      key={q.id}
                      href={`#exam-q-${q.id}`}
                      className={`w-7 h-7 rounded-lg text-[11px] font-mono font-bold flex items-center justify-center border transition-colors ${
                        answered
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {idx + 1}
                    </a>
                  );
                })}
              </div>
            </div>
          )}

          {/* Các nhóm câu hỏi trong đề thi */}
          {activeExamGroups.map((grp: any) => {
            const grpQuestions = activeExamQuestions.filter((q: any) => q.groupId === grp.id);
            const examTranscript = grp.audioAssetId
              ? examResult?.transcripts?.[grp.audioAssetId]
              : null;

            return (
              <div
                key={grp.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs"
              >
                <div className="border-b border-slate-100 pb-3 space-y-2">
                  <p className="text-xs sm:text-sm font-bold text-blue-700">
                    {grp.title ? `${grp.title}: ` : ''}
                    {grp.instruction}
                  </p>

                  {grp.audioUrl && (
                    <div className="flex items-center gap-2.5 bg-blue-50 border border-blue-200 rounded-xl p-3">
                      <Volume2 className="w-4 h-4 text-blue-600 shrink-0" />
                      <audio controls preload="none" src={grp.audioUrl} className="w-full h-8" />
                    </div>
                  )}

                  {examTranscript && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-1">
                      <p className="font-bold text-slate-900">Transcript bài nghe:</p>
                      <p className="whitespace-pre-wrap leading-relaxed">{examTranscript}</p>
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  {grpQuestions.map((q: any) => {
                    const qRes = examResult?.results?.[q.id];
                    return (
                      <div
                        id={`exam-q-${q.id}`}
                        key={q.id}
                        className={`p-3.5 rounded-xl border space-y-2 ${
                          qRes
                            ? qRes.isCorrect
                              ? 'bg-emerald-50/50 border-emerald-200'
                              : 'bg-rose-50/50 border-rose-200'
                            : 'bg-slate-50 border-slate-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs sm:text-sm font-medium text-slate-900">
                            <span className="font-mono font-bold text-blue-600 mr-1.5">
                              Câu {q.number}:
                            </span>
                            {q.prompt}
                          </p>
                          {qRes && (
                            <span className="shrink-0">
                              {qRes.isCorrect ? (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                              ) : (
                                <XCircle className="w-4 h-4 text-rose-600" />
                              )}
                            </span>
                          )}
                        </div>

                        {q.type === 'single_choice' && Array.isArray(q.options) ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {q.options.map((opt: any) => {
                              const isSelected = examAnswers[q.id] === opt.id;
                              const isCorrectOpt = qRes?.correctOptionId === opt.id;
                              return (
                                <label
                                  key={opt.id}
                                  className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                                    qRes
                                      ? isCorrectOpt
                                        ? 'bg-emerald-100 border-emerald-500 text-emerald-900 font-semibold'
                                        : isSelected && !qRes.isCorrect
                                        ? 'bg-rose-100 border-rose-500 text-rose-900'
                                        : 'bg-white border-slate-200 text-slate-600'
                                      : isSelected
                                      ? 'bg-blue-50 border-blue-500 text-blue-800 font-semibold'
                                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  <input
                                    type="radio"
                                    disabled={Boolean(examResult)}
                                    name={`exam-${q.id}`}
                                    checked={isSelected}
                                    onChange={() =>
                                      setExamAnswers((prev) => ({ ...prev, [q.id]: opt.id }))
                                    }
                                  />
                                  <span>
                                    <strong>{opt.id}.</strong> {opt.text}
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        ) : (
                          <input
                            type="text"
                            disabled={Boolean(examResult)}
                            value={examAnswers[q.id] || ''}
                            onChange={(e) =>
                              setExamAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                            }
                            placeholder="Nhập câu trả lời..."
                            className="w-full sm:w-96 h-9 bg-white border border-slate-200 rounded-lg px-3 text-xs outline-none focus:border-blue-500 disabled:bg-slate-100"
                          />
                        )}

                        {qRes && !qRes.isCorrect && (
                          <p className="text-xs text-rose-700 font-medium">
                            Đáp án đúng:{' '}
                            <strong>
                              {qRes.correctOptionId || qRes.acceptedAnswers?.join(' / ')}
                            </strong>
                          </p>
                        )}
                        {qRes?.explanation && (
                          <p className="text-xs text-slate-700 bg-white border border-slate-200 rounded-lg p-2.5">
                            <strong>Lời giải:</strong> {qRes.explanation}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Lịch sử các lần thi của bài này */}
          {Array.isArray(lesson.attempts) && lesson.attempts.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 shadow-xs">
              <h3 className="text-xs font-bold uppercase font-mono text-slate-700">
                Lịch sử thi bài này ({lesson.attempts.length} lần)
              </h3>
              <div className="divide-y divide-slate-100 text-xs">
                {lesson.attempts.map((att: any) => (
                  <div key={att.id} className="py-2 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-semibold text-slate-900">{att.testTitle}</span>
                      <span className="text-slate-400 ml-2">
                        {new Date(att.createdAt).toLocaleString('vi-VN')}
                      </span>
                    </div>
                    <span
                      className={`font-mono font-bold px-2 py-0.5 rounded ${
                        att.passed ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {att.scorePercent}% ({att.earnedPoints}/{att.maxPoints})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
