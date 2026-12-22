'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  Play,
  Search,
  CheckCircle2,
  Clock,
  Lock,
  ArrowUpDown,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/Button';
import { GoogleAuthButton } from '@/components/auth/GoogleAuthButton';

export default function MyCoursesPage() {
  const { user, isAuthLoaded, isGoogleConfigured } = useAuth();
  const [courses, setCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [tab, setTab] = useState<'all' | 'in_progress' | 'not_started' | 'completed'>('all');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Tất cả');
  const [sortBy, setSortBy] = useState<'recent' | 'purchased'>('recent');

  useEffect(() => {
    if (!user?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    fetch('/api/my-courses')
      .then((res) => (res.ok ? res.json() : []))
      .then((data) => setCourses(Array.isArray(data) ? data : []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user?.id]);

  const categories = useMemo(() => {
    const cats = Array.from(new Set(courses.map((c) => c.category).filter(Boolean)));
    return ['Tất cả', ...cats];
  }, [courses]);

  const filtered = useMemo(() => {
    return courses
      .filter((c) => {
        if (tab !== 'all' && c.learningStatus !== tab) return false;
        if (categoryFilter !== 'Tất cả' && c.category !== categoryFilter) return false;
        if (search.trim() && !c.title.toLowerCase().includes(search.trim().toLowerCase())) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'purchased') {
          return new Date(b.grantedAt).getTime() - new Date(a.grantedAt).getTime();
        }
        const aRecent = a.lastAccessedAt ? new Date(a.lastAccessedAt).getTime() : 0;
        const bRecent = b.lastAccessedAt ? new Date(b.lastAccessedAt).getTime() : 0;
        if (aRecent !== bRecent) return bRecent - aRecent;
        return new Date(b.grantedAt).getTime() - new Date(a.grantedAt).getTime();
      });
  }, [courses, tab, categoryFilter, search, sortBy]);

  if (!isAuthLoaded) {
    return <div className="py-20 text-center text-xs text-slate-400">Đang tải...</div>;
  }

  if (!user) {
    return (
      <div className="p-8 max-w-md mx-auto my-16 bg-white border border-slate-200 rounded-2xl text-center space-y-4 shadow-sm">
        <div className="w-12 h-12 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center mx-auto text-blue-600">
          <Lock className="w-6 h-6" />
        </div>
        <h1 className="text-lg font-bold text-slate-900">Khóa Học Của Tôi</h1>
        <p className="text-xs text-slate-600 leading-relaxed">
          Vui lòng đăng nhập tài khoản Google để xem các khóa học bạn đã sở hữu và tiếp tục lộ trình học tập.
        </p>
        {isGoogleConfigured && (
          <div className="flex justify-center py-2">
            <GoogleAuthButton />
          </div>
        )}
      </div>
    );
  }

  const tabs = [
    { id: 'all', label: 'Tất cả', count: courses.length },
    {
      id: 'in_progress',
      label: 'Đang học',
      count: courses.filter((c) => c.learningStatus === 'in_progress').length,
    },
    {
      id: 'not_started',
      label: 'Chưa bắt đầu',
      count: courses.filter((c) => c.learningStatus === 'not_started').length,
    },
    {
      id: 'completed',
      label: 'Đã hoàn thành',
      count: courses.filter((c) => c.learningStatus === 'completed').length,
    },
  ] as const;

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-150">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-xl lg:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="w-5 h-5 text-blue-600" />
            Khóa Học Của Tôi
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Quản lý các khóa học đã sở hữu, theo dõi tiến độ và học tiếp nhanh chóng
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link href="/paid-courses">
            <Button variant="outline" size="sm" className="text-xs font-semibold">
              Khám phá thêm khóa học
            </Button>
          </Link>
        </div>
      </div>

      {/* Filter & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Status Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer shrink-0 flex items-center gap-1.5 ${
                tab === t.id
                  ? 'bg-blue-600 text-white font-semibold shadow-xs'
                  : 'bg-white hover:bg-slate-50 text-slate-600 border border-slate-200'
              }`}
            >
              <span>{t.label}</span>
              <span
                className={`text-[10px] font-mono px-1.5 rounded ${
                  tab === t.id ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {t.count}
              </span>
            </button>
          ))}
        </div>

        {/* Search, Category, Sort */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-52">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm khóa học..."
              className="w-full h-8 bg-white border border-slate-200 rounded-lg pl-8 pr-3 text-xs text-slate-900 focus:border-blue-500 outline-none"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="h-8 bg-white border border-slate-200 rounded-lg px-2.5 text-xs text-slate-700 outline-none"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <button
            onClick={() => setSortBy(sortBy === 'recent' ? 'purchased' : 'recent')}
            className="h-8 px-3 bg-white border border-slate-200 rounded-lg text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
            <span>{sortBy === 'recent' ? 'Học gần nhất' : 'Ngày sở hữu'}</span>
          </button>
        </div>
      </div>

      {/* Courses Grid */}
      {loading ? (
        <div className="py-20 text-center text-xs text-slate-400">
          Đang tải khóa học của bạn...
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-16 text-center bg-white border border-dashed border-slate-200 rounded-2xl p-6 space-y-3">
          <p className="text-sm font-semibold text-slate-800">
            Chưa có khóa học nào trong mục này
          </p>
          <p className="text-xs text-slate-500">
            Hãy bắt đầu một khóa học miễn phí hoặc khám phá các khóa học chuyên sâu có phí.
          </p>
          <div className="flex justify-center gap-2 pt-1">
            <Link href="/">
              <Button variant="secondary" size="sm">Khóa học Free</Button>
            </Link>
            <Link href="/paid-courses">
              <Button variant="primary" size="sm">Khóa học Có phí</Button>
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filtered.map((course) => {
            const targetLessonId = course.lastLesson?.id || course.firstLessonId;
            const targetUrl = targetLessonId
              ? `/watch/${course.id}/${targetLessonId}`
              : `/courses/${course.id}`;
            const isCompleted = course.learningStatus === 'completed';

            return (
              <div
                key={course.id}
                className="bg-white border border-slate-200 hover:border-blue-300 hover:shadow-md rounded-2xl overflow-hidden flex flex-col transition-all"
              >
                <Link href={`/courses/${course.id}`} className="aspect-video bg-slate-100 relative overflow-hidden">
                  <img
                    src={course.thumbnail}
                    alt={course.title}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                  <span className="absolute top-3 left-3 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-white/95 text-slate-800 border border-slate-200">
                    {course.category}
                  </span>
                  {isCompleted && (
                    <span className="absolute top-3 right-3 px-2 py-0.5 rounded-md text-[10px] font-semibold bg-emerald-600 text-white flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      Hoàn thành
                    </span>
                  )}
                </Link>

                <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <Link href={`/courses/${course.id}`}>
                      <h3 className="font-bold text-sm sm:text-[15px] text-slate-900 hover:text-blue-600 line-clamp-2 leading-snug">
                        {course.title}
                      </h3>
                    </Link>

                    {/* Progress Bar */}
                    <div className="space-y-1 pt-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-slate-500">
                          Đã xong {course.completedLessons}/{course.totalLessons} bài
                        </span>
                        <span className="font-mono font-bold text-blue-600">
                          {course.progressPercentage}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isCompleted ? 'bg-emerald-500' : 'bg-blue-600'
                          }`}
                          style={{ width: `${course.progressPercentage}%` }}
                        />
                      </div>
                    </div>

                    {course.lastLesson && (
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 pt-1">
                        <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">
                          Gần nhất: <strong className="text-slate-700">{course.lastLesson.title}</strong>
                        </span>
                      </div>
                    )}
                  </div>

                  <Link href={targetUrl} className="block">
                    <Button variant="primary" size="sm" className="w-full gap-1.5 font-semibold">
                      <Play className="w-3.5 h-3.5 fill-current" />
                      {course.completedLessons > 0 || course.lastLesson
                        ? 'Tiếp tục học'
                        : 'Bắt đầu học'}
                    </Button>
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
