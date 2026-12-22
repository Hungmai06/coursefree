'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Play,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Lock,
  PlayCircle,
  Folder,
  PanelRightClose,
  PanelRightOpen,
  Sun,
  Moon,
  Maximize2,
  Minimize2,
  Bookmark,
  Flag,
  Search,
  FileText,
  Music,
  Image as ImageIcon,
  Archive,
  FileSpreadsheet,
  Presentation,
  Layers,
  X,
  Save,
  Check,
  MessageCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/lib/auth';
import { GoogleAuthButton } from '@/components/auth/GoogleAuthButton';
import { LessonContentViewer } from '@/components/video/LessonContentViewer';
import { formatVnd, openAdminContactMessage } from '@/lib/utils';

function isNodeFolder(node: any): boolean {
  if (node.children && Array.isArray(node.children) && node.children.length > 0) return true;
  if (node.type === 'lesson') return false;
  return node.type === 'chapter' || node.type === 'folder';
}

function extractLessonsFromTree(nodes: any[]): any[] {
  const result: any[] = [];
  function traverse(list: any[]) {
    if (!list || !Array.isArray(list)) return;
    for (const item of list) {
      if (item.children && Array.isArray(item.children) && item.children.length > 0) {
        traverse(item.children);
      } else if (!isNodeFolder(item)) {
        result.push(item);
      }
    }
  }
  traverse(nodes);
  return result;
}

function getFileIcon(fileType?: string | null) {
  switch (fileType) {
    case 'audio':
      return Music;
    case 'pdf':
    case 'docx':
      return FileText;
    case 'xlsx':
      return FileSpreadsheet;
    case 'pptx':
      return Presentation;
    case 'image':
      return ImageIcon;
    case 'archive':
      return Archive;
    default:
      return PlayCircle;
  }
}

export function WatchLessonClient({
  courseId,
  lessonId: initialLessonId,
}: {
  courseId: string;
  lessonId: string;
}) {
  const { user, isAuthLoaded, isGoogleConfigured } = useAuth();
  const [activeLessonId, setActiveLessonId] = useState(initialLessonId);

  // Dữ liệu từ API bảo mật /api/watch/:courseId/:lessonId
  const [loading, setLoading] = useState(true);
  const [watchData, setWatchData] = useState<any>(null);
  const [accessDenied, setAccessDenied] = useState(false);
  const [courseSummaryForBuy, setCourseSummaryForBuy] = useState<any>(null);
  const [contactPageUrl, setContactPageUrl] = useState('');

  // Preferences (Dark Mode, Focus/Theater Mode, Sidebar)
  const [darkMode, setDarkMode] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // Sidebar search & filter
  const [lessonSearch, setLessonSearch] = useState('');
  const [lessonFilter, setLessonFilter] = useState<'all' | 'uncompleted' | 'completed' | 'bookmarked'>('all');
  const [collapsedFolders, setCollapsedFolders] = useState<Record<string, boolean>>({});

  // Progress & Notes
  const [completedIds, setCompletedIds] = useState<Set<string>>(new Set());
  const [bookmarkedIds, setBookmarkedIds] = useState<Set<string>>(new Set());
  const [noteText, setNoteText] = useState('');
  const [noteSaved, setNoteSaved] = useState(false);
  const [activeTab, setActiveTab] = useState<'overview' | 'materials' | 'notes'>('overview');

  // Report modal
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('video_error');
  const [reportDesc, setReportDesc] = useState('');
  const [reportSent, setReportSent] = useState(false);

  // Load saved UI preferences
  useEffect(() => {
    try {
      setDarkMode(localStorage.getItem('cf_dark_mode') === '1');
      setFocusMode(localStorage.getItem('cf_focus_mode') === '1');
    } catch {}
  }, []);

  const toggleDarkMode = () => {
    setDarkMode((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('cf_dark_mode', next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const toggleFocusMode = () => {
    setFocusMode((prev) => {
      const next = !prev;
      if (next) setSidebarOpen(false);
      else setSidebarOpen(true);
      try {
        localStorage.setItem('cf_focus_mode', next ? '1' : '0');
      } catch {}
      return next;
    });
  };

  const loadLessonData = async (targetLessonId: string) => {
    if (!user?.id) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setAccessDenied(false);
      const res = await fetch(`/api/watch/${courseId}/${targetLessonId}`);

      if (res.status === 403) {
        setAccessDenied(true);
        const [cRes, cfgRes] = await Promise.all([
          fetch(`/api/courses/${courseId}`),
          fetch('/api/config/community'),
        ]);
        if (cRes.ok) setCourseSummaryForBuy(await cRes.json());
        if (cfgRes.ok) {
          const cfg = await cfgRes.json();
          setContactPageUrl(cfg.contactPageUrl || cfg.zaloUrl || cfg.telegramUrl || '');
        }
        return;
      }

      if (res.ok) {
        const data = await res.json();
        setWatchData(data);
        setNoteText(data.currentLesson?.note || '');

        const flat = extractLessonsFromTree(data.tree || []);
        const compSet = new Set<string>();
        const bookSet = new Set<string>();
        for (const item of flat) {
          if (item.progress?.completed) compSet.add(String(item.id));
          if (item.progress?.isBookmarked) bookSet.add(String(item.id));
        }
        if (data.currentLesson?.completed) compSet.add(String(data.currentLesson.id));
        if (data.currentLesson?.isBookmarked) bookSet.add(String(data.currentLesson.id));
        setCompletedIds(compSet);
        setBookmarkedIds(bookSet);

        // Tự động lưu bài học gần nhất khi chuyển bài
        fetch('/api/progress', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lessonId: targetLessonId }),
        }).catch(() => {});
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAuthLoaded && user?.id) {
      loadLessonData(activeLessonId);
    } else if (isAuthLoaded && !user) {
      setLoading(false);
    }
  }, [isAuthLoaded, user?.id, courseId, activeLessonId]);

  const switchLesson = (newLessonId: string) => {
    if (newLessonId === activeLessonId) return;
    setActiveLessonId(newLessonId);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `/watch/${courseId}/${newLessonId}`);
    }
  };

  const allLessonsFlat = useMemo(() => {
    return extractLessonsFromTree(watchData?.tree || []);
  }, [watchData?.tree]);

  const currentIndex = allLessonsFlat.findIndex((l) => String(l.id) === String(activeLessonId));
  const prevLesson = currentIndex > 0 ? allLessonsFlat[currentIndex - 1] : null;
  const nextLesson =
    currentIndex !== -1 && currentIndex < allLessonsFlat.length - 1
      ? allLessonsFlat[currentIndex + 1]
      : null;

  // Mở full tất cả bài học khi đã có quyền (hasAccess); nếu chưa sở hữu chỉ cho học thử bài đầu tiên hoặc bài isFreePreview
  const isLessonUnlocked = (id: string) => {
    if (watchData?.hasAccess || watchData?.course?.isFree) return true;
    const idx = allLessonsFlat.findIndex((l) => String(l.id) === String(id));
    if (idx === 0) return true;
    return Boolean(allLessonsFlat[idx]?.isFreePreview);
  };

  const isCurrentCompleted = completedIds.has(String(activeLessonId));
  const isCurrentBookmarked = bookmarkedIds.has(String(activeLessonId));
  const totalLessons = allLessonsFlat.length;
  const completedCount = completedIds.size;
  const progressPercent = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;

  const materialsList = useMemo(() => {
    const list: { title: string; url?: string }[] = [];
    try {
      if (watchData?.course?.materials) {
        const parsed = JSON.parse(watchData.course.materials);
        if (Array.isArray(parsed)) list.push(...parsed);
      }
    } catch {}
    return list;
  }, [watchData?.course?.materials]);

  const handleToggleComplete = async () => {
    const nextState = !isCurrentCompleted;
    setCompletedIds((prev) => {
      const next = new Set(prev);
      if (nextState) next.add(String(activeLessonId));
      else next.delete(String(activeLessonId));
      return next;
    });
    await fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lessonId: activeLessonId, completed: nextState }),
    }).catch(() => {});
  };

  const handleToggleBookmark = async () => {
    const nextState = !isCurrentBookmarked;
    setBookmarkedIds((prev) => {
      const next = new Set(prev);
      if (nextState) next.add(String(activeLessonId));
      else next.delete(String(activeLessonId));
      return next;
    });
    await fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lessonId: activeLessonId, isBookmarked: nextState }),
    }).catch(() => {});
  };

  const handleSaveNote = async () => {
    const res = await fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lessonId: activeLessonId, note: noteText }),
    });
    if (res.ok) {
      setNoteSaved(true);
      setTimeout(() => setNoteSaved(false), 2000);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        courseId,
        lessonId: activeLessonId,
        reason: reportReason,
        description: reportDesc,
      }),
    });
    if (res.ok) {
      setReportSent(true);
      setTimeout(() => {
        setShowReportModal(false);
        setReportSent(false);
        setReportDesc('');
      }, 1500);
    }
  };

  if (!isAuthLoaded) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center text-xs text-slate-400">
        Đang kiểm tra trạng thái đăng nhập...
      </div>
    );
  }

  // Bắt buộc đăng nhập khi học
  if (!user) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-8 text-center space-y-5 shadow-xl">
          <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center mx-auto text-blue-600">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-slate-900">Yêu Cầu Đăng Nhập Để Học</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Vui lòng đăng nhập tài khoản Google để xác thực quyền học và lưu tiến độ bài học của bạn.
            </p>
          </div>
          {isGoogleConfigured ? (
            <div className="py-1 flex justify-center">
              <GoogleAuthButton />
            </div>
          ) : (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-[11px] text-amber-800">
              Chưa cấu hình Google Client ID trong Frontend/.env.local.
            </div>
          )}
          <Link href={`/courses/${courseId}`} className="inline-block">
            <Button variant="ghost" size="sm" className="text-xs text-slate-500 gap-1">
              <ChevronLeft className="w-3.5 h-3.5" /> Quay lại khóa học
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  // Chưa mua khóa học có phí
  if (accessDenied) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-2xl max-w-md w-full p-8 text-center space-y-5 shadow-xl">
          <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto text-amber-600">
            <Lock className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-bold text-slate-900">Khóa Học Yêu Cầu Sở Hữu</h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Bạn chưa sở hữu khóa học <strong>{courseSummaryForBuy?.title || ''}</strong>. Vui lòng mua khóa học để mở khóa toàn bộ video và tài liệu.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 justify-center">
            {courseSummaryForBuy && (
              <Button
                variant="primary"
                size="md"
                onClick={() =>
                  openAdminContactMessage(
                    contactPageUrl,
                    courseSummaryForBuy.title,
                    formatVnd(courseSummaryForBuy.price),
                    user?.email
                  )
                }
                className="gap-1.5"
              >
                <MessageCircle className="w-4 h-4" /> Liên hệ Admin mở khóa
              </Button>
            )}
            <Link href={`/courses/${courseId}`}>
              <Button variant="secondary" size="md" className="gap-1.5">
                <ChevronLeft className="w-4 h-4" /> Xem chi tiết khóa học
              </Button>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const currentLesson = watchData?.currentLesson;
  const course = watchData?.course;

  const renderSidebarTree = (nodes: any[]) => {
    return nodes.map((node) => {
      if (isNodeFolder(node)) {
        const isOpen = collapsedFolders[node.id] !== true;
        return (
          <div key={node.id} className="space-y-1">
            <button
              onClick={() => setCollapsedFolders((p) => ({ ...p, [node.id]: isOpen }))}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                darkMode
                  ? 'bg-slate-800/80 hover:bg-slate-800 text-slate-200'
                  : 'bg-slate-50 hover:bg-slate-100 text-slate-800 border border-slate-200'
              }`}
            >
              <div className="flex items-center gap-2 truncate">
                {isOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                )}
                <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                <span className="truncate">{node.title}</span>
              </div>
            </button>
            {isOpen && node.children && (
              <div className={`pl-2.5 ml-2.5 border-l space-y-1 ${darkMode ? 'border-slate-800' : 'border-slate-200'}`}>
                {renderSidebarTree(node.children)}
              </div>
            )}
          </div>
        );
      }

      const isActive = String(node.id) === String(activeLessonId);
      const isDone = completedIds.has(String(node.id));
      const isBook = bookmarkedIds.has(String(node.id));
      const unlocked = isLessonUnlocked(String(node.id));

      // Filter & Search
      if (lessonSearch.trim() && !node.title.toLowerCase().includes(lessonSearch.trim().toLowerCase())) {
        return null;
      }
      if (lessonFilter === 'completed' && !isDone) return null;
      if (lessonFilter === 'uncompleted' && isDone) return null;
      if (lessonFilter === 'bookmarked' && !isBook) return null;

      const idx = allLessonsFlat.findIndex((l) => String(l.id) === String(node.id));
      const TypeIcon = getFileIcon(node.fileType);

      return (
        <button
          key={node.id}
          disabled={!unlocked}
          onClick={() => unlocked && switchLesson(String(node.id))}
          className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-start gap-2.5 ${
            isActive
              ? darkMode
                ? 'bg-blue-900/40 border-blue-500 text-white'
                : 'bg-blue-50 border-blue-300 text-blue-950 shadow-2xs'
              : !unlocked
              ? darkMode
                ? 'bg-slate-900/40 border-slate-800 text-slate-500 cursor-not-allowed'
                : 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
              : darkMode
              ? 'bg-slate-900 border-slate-800 hover:border-slate-700 text-slate-300 cursor-pointer'
              : 'bg-white border-slate-200 hover:border-blue-200 text-slate-700 cursor-pointer'
          }`}
        >
          <div className="mt-0.5 shrink-0">
            {isDone ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
            ) : !unlocked ? (
              <Lock className="w-4 h-4 text-slate-400" />
            ) : (
              <TypeIcon className={`w-4 h-4 ${isActive ? 'text-blue-500' : 'text-slate-400'}`} />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[10px] font-mono opacity-70">
                Bài {idx >= 0 ? idx + 1 : ''}
              </span>
              <div className="flex items-center gap-1.5">
                {isBook && <Bookmark className="w-3 h-3 text-amber-500 fill-amber-500" />}
                {node.duration && <span className="text-[10px] font-mono opacity-70">{node.duration}</span>}
              </div>
            </div>
            <p className={`text-xs leading-snug line-clamp-2 mt-0.5 ${isActive ? 'font-semibold' : 'font-medium'}`}>
              {node.title}
            </p>
          </div>
        </button>
      );
    });
  };

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors ${
        darkMode ? 'bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'
      }`}
    >
      {/* Header 60px */}
      <header
        className={`h-[60px] px-4 lg:px-6 border-b flex items-center justify-between shrink-0 sticky top-0 z-30 ${
          darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href={`/courses/${courseId}`}
            className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 shrink-0 ${
              darkMode
                ? 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <ChevronLeft className="w-4 h-4 text-blue-600" />
            <span className="hidden sm:inline">Quay lại</span>
          </Link>

          <Link href="/" className="hidden sm:flex items-center gap-1.5 shrink-0">
            <img src="/icon.png" alt="Logo" className="w-6 h-6 rounded object-contain" />
          </Link>

          <h1 className="text-xs sm:text-sm font-bold truncate max-w-[180px] sm:max-w-md">
            {course?.title || 'Đang tải khóa học...'}
          </h1>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {/* Tiến độ học tập */}
          <div
            className={`hidden md:flex items-center gap-2.5 px-3 py-1.5 rounded-full border text-xs font-mono ${
              darkMode ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-200'
            }`}
          >
            <div className="w-16 h-1.5 bg-slate-300/40 rounded-full overflow-hidden">
              <div className="h-full bg-blue-600 rounded-full" style={{ width: `${progressPercent}%` }} />
            </div>
            <span className="font-bold text-blue-600">
              {completedCount}/{totalLessons} ({progressPercent}%)
            </span>
          </div>

          {/* Dark Mode Toggle */}
          <button
            onClick={toggleDarkMode}
            title={darkMode ? 'Chế độ sáng' : 'Chế độ tối'}
            className={`p-2 rounded-lg border cursor-pointer ${
              darkMode ? 'bg-slate-800 border-slate-700 text-amber-400' : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {/* Focus / Theater Mode */}
          <button
            onClick={toggleFocusMode}
            title={focusMode ? 'Thoát chế độ tập trung' : 'Chế độ rạp chiếu / Tập trung'}
            className={`p-2 rounded-lg border cursor-pointer hidden lg:flex ${
              focusMode
                ? 'bg-blue-600 border-blue-600 text-white'
                : darkMode
                ? 'bg-slate-800 border-slate-700 text-slate-300'
                : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            {focusMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          {/* Toggle Sidebar */}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            title="Ẩn/Hiện danh sách bài học"
            className={`p-2 rounded-lg border cursor-pointer ${
              darkMode ? 'bg-slate-800 border-slate-700 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            {sidebarOpen ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
          </button>

          {user.image && (
            <img
              src={user.image}
              alt={user.name}
              className="w-7 h-7 rounded-full border border-slate-300 object-cover hidden sm:block"
            />
          )}
        </div>
      </header>

      {/* Main Layout: ~72% Content / ~28% Sidebar on Desktop */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        {/* Content Area */}
        <main
          className={`flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 ${
            sidebarOpen && !focusMode ? 'lg:w-[72%]' : 'w-full max-w-6xl mx-auto'
          }`}
        >
          {loading ? (
            <div className="aspect-video w-full rounded-2xl bg-slate-900 animate-pulse flex items-center justify-center text-xs text-slate-400">
              Đang tải bài học...
            </div>
          ) : !isLessonUnlocked(activeLessonId) ? (
            <div
              className={`aspect-video w-full rounded-2xl border flex flex-col items-center justify-center p-6 text-center space-y-3 ${
                darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
              }`}
            >
              <Lock className="w-10 h-10 text-amber-500" />
              <h2 className="text-base font-bold">Bài học đang được khóa tuần tự</h2>
              <p className="text-xs opacity-75 max-w-sm">
                Hãy hoàn thành bài học liền trước và bấm &quot;Đánh dấu hoàn thành&quot; để mở khóa bài này.
              </p>
              {prevLesson && (
                <Button variant="primary" size="sm" onClick={() => switchLesson(String(prevLesson.id))}>
                  Quay lại bài trước
                </Button>
              )}
            </div>
          ) : currentLesson ? (
            <>
              <LessonContentViewer lesson={currentLesson} darkMode={darkMode} />

              {/* Khu vực điều khiển dưới video */}
              <div
                className={`rounded-2xl border p-4 sm:p-5 space-y-4 ${
                  darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 text-xs opacity-70 flex-wrap">
                      {watchData?.chapterTitle && <span>{watchData.chapterTitle}</span>}
                      <span>•</span>
                      <span className="font-mono">
                        Bài {currentIndex + 1}/{totalLessons}
                      </span>
                    </div>
                    <h2 className="text-base sm:text-lg font-bold leading-snug">{currentLesson.title}</h2>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!prevLesson}
                      onClick={() => prevLesson && switchLesson(String(prevLesson.id))}
                      className="gap-1 text-xs"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" /> Bài trước
                    </Button>

                    <Button
                      variant={isCurrentCompleted ? 'secondary' : 'primary'}
                      size="sm"
                      onClick={handleToggleComplete}
                      className={`gap-1.5 text-xs font-semibold ${
                        isCurrentCompleted ? 'text-emerald-600 border-emerald-300' : ''
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {isCurrentCompleted ? 'Đã hoàn thành' : 'Đánh dấu hoàn thành'}
                    </Button>

                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!nextLesson || !isLessonUnlocked(String(nextLesson.id))}
                      onClick={() => nextLesson && switchLesson(String(nextLesson.id))}
                      className="gap-1 text-xs"
                    >
                      Bài tiếp <ChevronRight className="w-3.5 h-3.5" />
                    </Button>

                    <button
                      onClick={handleToggleBookmark}
                      title="Lưu bài học"
                      className={`p-2 rounded-lg border cursor-pointer ${
                        isCurrentBookmarked
                          ? 'bg-amber-50 border-amber-300 text-amber-600'
                          : darkMode
                          ? 'border-slate-700 text-slate-400'
                          : 'border-slate-200 text-slate-500'
                      }`}
                    >
                      <Bookmark className={`w-4 h-4 ${isCurrentBookmarked ? 'fill-amber-500' : ''}`} />
                    </button>

                    <button
                      onClick={() => setShowReportModal(true)}
                      title="Báo lỗi bài học"
                      className={`p-2 rounded-lg border cursor-pointer ${
                        darkMode ? 'border-slate-700 text-slate-400 hover:text-rose-400' : 'border-slate-200 text-slate-500 hover:text-rose-600'
                      }`}
                    >
                      <Flag className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Tabs: Tổng quan, Tài liệu (ẩn nếu trống), Ghi chú cá nhân */}
                {!focusMode && (
                  <div className="pt-3 border-t border-slate-200/20 space-y-4">
                    <div className="flex items-center gap-4 border-b border-slate-200/20 text-xs font-semibold">
                      <button
                        onClick={() => setActiveTab('overview')}
                        className={`pb-2 border-b-2 cursor-pointer ${
                          activeTab === 'overview' ? 'border-blue-600 text-blue-600' : 'border-transparent opacity-60'
                        }`}
                      >
                        Tổng quan
                      </button>
                      {materialsList.length > 0 && (
                        <button
                          onClick={() => setActiveTab('materials')}
                          className={`pb-2 border-b-2 cursor-pointer ${
                            activeTab === 'materials' ? 'border-blue-600 text-blue-600' : 'border-transparent opacity-60'
                          }`}
                        >
                          Tài liệu ({materialsList.length})
                        </button>
                      )}
                      <button
                        onClick={() => setActiveTab('notes')}
                        className={`pb-2 border-b-2 cursor-pointer ${
                          activeTab === 'notes' ? 'border-blue-600 text-blue-600' : 'border-transparent opacity-60'
                        }`}
                      >
                        Ghi chú cá nhân
                      </button>
                    </div>

                    {activeTab === 'overview' && (
                      <div className="text-xs opacity-80 space-y-1">
                        <p>
                          Khóa học: <strong>{course?.title}</strong>
                        </p>
                        <p>
                          Bài học hiện tại: <strong>{currentLesson.title}</strong>
                          {currentLesson.fileSize ? ` • Dung lượng: ${currentLesson.fileSize}` : ''}
                        </p>
                      </div>
                    )}

                    {activeTab === 'materials' && materialsList.length > 0 && (
                      <div className="space-y-2">
                        {materialsList.map((m, i) => (
                          <div
                            key={i}
                            className={`flex items-center justify-between p-2.5 rounded-xl border text-xs ${
                              darkMode ? 'border-slate-800 bg-slate-800/40' : 'border-slate-200 bg-slate-50'
                            }`}
                          >
                            <span>{m.title}</span>
                            {m.url && (
                              <a
                                href={m.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-blue-600 font-semibold hover:underline"
                              >
                                Mở tài liệu
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {activeTab === 'notes' && (
                      <div className="space-y-2">
                        <textarea
                          rows={4}
                          value={noteText}
                          onChange={(e) => setNoteText(e.target.value)}
                          placeholder="Viết ghi chú cá nhân cho bài học này..."
                          className={`w-full rounded-xl border p-3 text-xs outline-none focus:border-blue-500 ${
                            darkMode
                              ? 'bg-slate-950 border-slate-800 text-slate-100'
                              : 'bg-slate-50 border-slate-200 text-slate-900'
                          }`}
                        />
                        <div className="flex items-center justify-between">
                          {noteSaved ? (
                            <span className="text-xs text-emerald-500 flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" /> Đã lưu ghi chú
                            </span>
                          ) : (
                            <span />
                          )}
                          <Button variant="primary" size="sm" onClick={handleSaveNote} className="gap-1.5 text-xs">
                            <Save className="w-3.5 h-3.5" /> Lưu ghi chú
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </main>

        {/* Sidebar bài học (~28% Desktop, accordion/drawer below on Mobile) */}
        {sidebarOpen && !focusMode && (
          <aside
            className={`lg:w-[28%] lg:min-w-[320px] lg:max-w-[400px] border-t lg:border-t-0 lg:border-l flex flex-col lg:h-[calc(100vh-60px)] lg:sticky lg:top-[60px] ${
              darkMode ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
            }`}
          >
            <div className={`p-3.5 border-b space-y-3 ${darkMode ? 'border-slate-800' : 'border-slate-200'}`}>
              <div className="flex items-center justify-between text-xs font-bold">
                <span>Nội dung khóa học</span>
                <span className="font-mono text-blue-600">
                  {completedCount}/{totalLessons} bài
                </span>
              </div>

              <div className="w-full h-1.5 bg-slate-200/50 rounded-full overflow-hidden">
                <div className="h-full bg-blue-600 rounded-full transition-all" style={{ width: `${progressPercent}%` }} />
              </div>

              {/* Search */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={lessonSearch}
                  onChange={(e) => setLessonSearch(e.target.value)}
                  placeholder="Tìm bài học..."
                  className={`w-full h-8 rounded-lg border pl-8 pr-3 text-xs outline-none focus:border-blue-500 ${
                    darkMode ? 'bg-slate-950 border-slate-800 text-slate-100' : 'bg-slate-50 border-slate-200'
                  }`}
                />
              </div>

              {/* Filter Pills */}
              <div className="flex items-center gap-1 overflow-x-auto text-[11px]">
                {[
                  { id: 'all', label: 'Tất cả' },
                  { id: 'uncompleted', label: 'Chưa học' },
                  { id: 'completed', label: 'Đã học' },
                  { id: 'bookmarked', label: 'Đã lưu' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setLessonFilter(f.id as any)}
                    className={`px-2.5 py-1 rounded-md font-medium cursor-pointer shrink-0 ${
                      lessonFilter === f.id
                        ? 'bg-blue-600 text-white'
                        : darkMode
                        ? 'bg-slate-800 text-slate-300'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {renderSidebarTree(watchData?.tree || [])}
            </div>
          </aside>
        )}
      </div>

      {/* Modal Báo Lỗi Bài Học */}
      {showReportModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
          <div className="bg-white text-slate-900 border border-slate-200 rounded-2xl w-full max-w-md p-6 relative space-y-4 shadow-2xl">
            <button
              onClick={() => setShowReportModal(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-base font-bold">Báo Lỗi Bài Học</h3>
            <form onSubmit={handleSubmitReport} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Loại lỗi</label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="w-full h-9 border border-slate-200 rounded-lg px-3 text-xs bg-slate-50"
                >
                  <option value="video_error">Video không phát được</option>
                  <option value="no_permission">Không có quyền truy cập Drive</option>
                  <option value="wrong_content">Video sai nội dung</option>
                  <option value="missing_material">Tài liệu bị thiếu</option>
                  <option value="other">Nội dung khác</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Mô tả chi tiết</label>
                <textarea
                  rows={3}
                  value={reportDesc}
                  onChange={(e) => setReportDesc(e.target.value)}
                  placeholder="Mô tả lỗi bạn gặp phải..."
                  className="w-full border border-slate-200 rounded-lg p-3 text-xs bg-slate-50"
                />
              </div>
              {reportSent ? (
                <p className="text-xs font-semibold text-emerald-600">
                  Đã gửi báo lỗi thành công! Admin sẽ kiểm tra sớm.
                </p>
              ) : (
                <Button type="submit" variant="primary" size="sm" className="w-full font-semibold">
                  Gửi báo lỗi
                </Button>
              )}
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
