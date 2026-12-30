'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  GraduationCap,
  ChevronDown,
  ChevronRight,
  Clock,
  CheckCircle2,
  BookOpen,
  PenTool,
  Award,
  Search,
  PlayCircle,
  ArrowRight,
  CircleDot,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/Button';

interface RoadmapLesson {
  id: string;
  moduleId: string;
  order: number;
  title: string;
  objective?: string | null;
  estimatedMinutes: number;
  durationMinutes: number;
  passPercent: number;
  testsCount: number;
  questionsCount: number;
  status: 'not_started' | 'in_progress' | 'completed';
  progress: {
    theoryDone: boolean;
    practiceDone: boolean;
    examScore: number | null;
    bestExamScore: number | null;
    examPassed: boolean;
  } | null;
}

interface RoadmapModule {
  id: string;
  title: string;
  order: number;
  lessons: RoadmapLesson[];
}

export default function EnglishRoadmapPage() {
  const { user, isAdmin } = useAuth();
  const [modules, setModules] = useState<RoadmapModule[]>([]);
  const [stats, setStats] = useState({
    totalModules: 0,
    totalLessons: 0,
    completedLessons: 0,
    inProgressLessons: 0,
  });
  const [lastLessonId, setLastLessonId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [openModules, setOpenModules] = useState<Record<string, boolean>>({});

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const res = await fetch('/api/english/roadmap', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          const mods: RoadmapModule[] = data.modules || [];
          setModules(mods);
          setStats(
            data.stats || {
              totalModules: mods.length,
              totalLessons: 0,
              completedLessons: 0,
              inProgressLessons: 0,
            }
          );
          const localLast =
            typeof window !== 'undefined' ? localStorage.getItem('english_last_lesson') : null;
          setLastLessonId(data.lastLessonId || localLast || mods[0]?.lessons?.[0]?.id || null);
          if (mods.length > 0) {
            setOpenModules({ [mods[0].id]: true });
          }
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [user?.id]);

  const filteredModules = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return modules;
    return modules
      .map((m) => ({
        ...m,
        lessons: m.lessons.filter(
          (l) =>
            l.title.toLowerCase().includes(q) ||
            (l.objective || '').toLowerCase().includes(q) ||
            m.title.toLowerCase().includes(q)
        ),
      }))
      .filter((m) => m.lessons.length > 0);
  }, [modules, search]);

  const lastLessonInfo = useMemo(() => {
    if (!lastLessonId) return null;
    for (const m of modules) {
      const found = m.lessons.find((l) => l.id === lastLessonId);
      if (found) return found;
    }
    return null;
  }, [modules, lastLessonId]);

  const progressPercent =
    stats.totalLessons > 0 ? Math.round((stats.completedLessons / stats.totalLessons) * 100) : 0;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-6 animate-in fade-in duration-150">
      <Link className="text-sm font-semibold text-blue-700" href="/hoc-tieng-anh">← Học tiếng Anh</Link>
      {/* Header Banner */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-semibold">
              <GraduationCap className="w-3.5 h-3.5" />
              LỘ TRÌNH {stats.totalModules || 8} CHỦ ĐỀ • {stats.totalLessons || 48} BÀI HỌC
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              Lấy Gốc Tiếng Anh Từ Đầu
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
              Mỗi bài học gồm 3 phần trực quan: <strong>Lý thuyết</strong> song ngữ dễ hiểu,{' '}
              <strong>Bài tập</strong> giải thích chi tiết từng đáp án và <strong>2 Đề thi online</strong> chấm điểm tự động.
            </p>
            {lastLessonInfo && (
              <div className="pt-2">
                <Link href={`/lay-goc-tieng-anh/${lastLessonInfo.id}`}>
                  <Button variant="primary" size="sm" className="gap-1.5 shadow-xs">
                    <span>
                      Tiếp tục học: Bài {lastLessonInfo.order} — {lastLessonInfo.title}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              </div>
            )}
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 min-w-[230px] space-y-2 shrink-0">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Tiến độ học tập</span>
              <span className="font-mono font-bold text-blue-600">{progressPercent}%</span>
            </div>
            <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 rounded-full transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>{stats.completedLessons}/{stats.totalLessons} hoàn thành</span>
              <span>{stats.inProgressLessons} đang học</span>
            </div>
          </div>
        </div>

        {/* Search & Quick Actions */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="relative w-full sm:w-80">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm nhanh bài học (vd: To be, Phát âm...)"
              className="w-full h-9 bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-3 text-xs outline-none focus:bg-white focus:border-blue-500"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const allOpen: Record<string, boolean> = {};
                modules.forEach((m) => (allOpen[m.id] = true));
                setOpenModules(allOpen);
              }}
              className="text-xs font-medium text-slate-600 hover:text-blue-600 cursor-pointer px-2.5 py-1.5 rounded-lg hover:bg-slate-50"
            >
              Mở tất cả
            </button>
            <button
              type="button"
              onClick={() => setOpenModules({})}
              className="text-xs font-medium text-slate-600 hover:text-blue-600 cursor-pointer px-2.5 py-1.5 rounded-lg hover:bg-slate-50"
            >
              Thu gọn
            </button>
          </div>
        </div>
      </div>

      {/* Modules & Lessons List */}
      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-2xl animate-pulse" />
          ))}
        </div>
      ) : modules.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-10 text-center space-y-3">
          <GraduationCap className="w-10 h-10 text-slate-300 mx-auto" />
          <h2 className="text-base font-bold text-slate-800">Chưa có dữ liệu lộ trình Lấy gốc tiếng Anh</h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Quản trị viên cần vào trang Admin → tab <strong>Lấy gốc tiếng Anh</strong> để import file JSON v4-native.
          </p>
          {isAdmin && (
            <Link href="/admin">
              <Button variant="primary" size="sm">Đi tới trang Quản trị Admin</Button>
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredModules.map((mod) => {
            const isOpen = search.trim() ? true : Boolean(openModules[mod.id]);
            const doneCount = mod.lessons.filter((l) => l.status === 'completed').length;

            return (
              <div
                key={mod.id}
                className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs"
              >
                <button
                  type="button"
                  onClick={() =>
                    setOpenModules((prev) => ({ ...prev, [mod.id]: !prev[mod.id] }))
                  }
                  className="w-full px-5 py-4 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 font-mono font-bold text-xs flex items-center justify-center shrink-0">
                      C{mod.order}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                        Chủ đề {mod.order}: {mod.title}
                      </h2>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {mod.lessons.length} bài học • Đã hoàn thành {doneCount}/{mod.lessons.length}
                      </p>
                    </div>
                  </div>
                  {isOpen ? (
                    <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                  )}
                </button>

                {isOpen && (
                  <div className="border-t border-slate-100 divide-y divide-slate-100">
                    {mod.lessons.map((lesson) => {
                      const prog = lesson.progress;
                      return (
                        <Link
                          key={lesson.id}
                          href={`/lay-goc-tieng-anh/${lesson.id}`}
                          className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-blue-50/30 transition-colors group"
                        >
                          <div className="flex items-start gap-3 min-w-0 flex-1">
                            {lesson.status === 'completed' ? (
                              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                            ) : lesson.status === 'in_progress' ? (
                              <CircleDot className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                            ) : (
                              <PlayCircle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5 group-hover:text-blue-600" />
                            )}
                            <div className="min-w-0 space-y-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                  Bài {lesson.order}
                                </span>
                                <h3 className="text-xs sm:text-sm font-semibold text-slate-900 group-hover:text-blue-600 transition-colors">
                                  {lesson.title}
                                </h3>
                                {lesson.status === 'completed' ? (
                                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    Đã hoàn thành
                                  </span>
                                ) : lesson.status === 'in_progress' ? (
                                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200">
                                    Đang học
                                  </span>
                                ) : (
                                  <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">
                                    Chưa học
                                  </span>
                                )}
                              </div>
                              {lesson.objective && (
                                <p className="text-[11px] text-slate-500 line-clamp-1">
                                  {lesson.objective}
                                </p>
                              )}
                              <div className="flex items-center gap-3 flex-wrap text-[11px] text-slate-400">
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="w-3 h-3" /> {lesson.estimatedMinutes} phút
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <BookOpen className="w-3 h-3" /> Lý thuyết
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <PenTool className="w-3 h-3" /> Bài tập
                                </span>
                                <span className="inline-flex items-center gap-1">
                                  <Award className="w-3 h-3" /> {lesson.testsCount || 2} đề thi
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            {prog?.bestExamScore !== null && prog?.bestExamScore !== undefined && (
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-mono font-bold border ${
                                  prog.examPassed
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-amber-50 text-amber-700 border-amber-200'
                                }`}
                                title="Điểm thi cao nhất"
                              >
                                Cao nhất: {prog.bestExamScore}%
                              </span>
                            )}
                            <span className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold group-hover:bg-blue-600 group-hover:text-white transition-colors">
                              {lesson.status === 'in_progress' ? 'Học tiếp' : 'Vào học'}
                            </span>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
