'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  Play,
  BookOpen,
  ChevronRight,
  ChevronDown,
  Lock,
  CheckCircle2,
  PlayCircle,
  Folder,
  AlertCircle,
  FileText,
  Music,
  Image as ImageIcon,
  Archive,
  MessageCircle,
  MonitorSmartphone,
  Clock,
  ShieldCheck,
  Calendar,
  HelpCircle,
  Check,
  FileSpreadsheet,
  Presentation,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/lib/auth';
import { formatVnd, calcDiscountPercent, openAdminContactMessage } from '@/lib/utils';

function isNodeFolder(node: any): boolean {
  if (node.children && Array.isArray(node.children) && node.children.length > 0) return true;
  const title = (node.title || '').trim().toLowerCase();
  if (/\.(mp4|mkv|webm|avi|mov|flv|wmv|m4v|mp3|wav|zip|rar|7z|tar|gz|pdf|docx?|xlsx?|pptx?|jpe?g|png|txt)$/i.test(title)) {
    return false;
  }
  if (node.type === 'lesson') return false;
  return node.type === 'chapter' || node.type === 'folder';
}

function countLessonsRecursive(node: any): number {
  if (!isNodeFolder(node)) return 1;
  if (!node.children || !Array.isArray(node.children)) return 0;
  return node.children.reduce((acc: number, c: any) => acc + countLessonsRecursive(c), 0);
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

function isLessonNodeCompleted(node: any): boolean {
  if (!node) return false;
  if (node.completed === true) return true;
  if (node.progress) {
    if (Array.isArray(node.progress)) return node.progress.some((p: any) => Boolean(p.completed));
    if (typeof node.progress === 'object') return Boolean(node.progress.completed);
  }
  return false;
}

function safeParseJson<T>(raw: any, fallback: T): T {
  if (!raw) return fallback;
  if (typeof raw !== 'string') return raw as T;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getFileTypeMeta(fileType?: string | null) {
  switch (fileType) {
    case 'audio':
      return { label: 'Audio', Icon: Music };
    case 'pdf':
      return { label: 'Tài liệu PDF', Icon: FileText };
    case 'docx':
      return { label: 'Tài liệu Word', Icon: FileText };
    case 'xlsx':
      return { label: 'Tài liệu Excel', Icon: FileSpreadsheet };
    case 'pptx':
      return { label: 'Tài liệu Slide', Icon: Presentation };
    case 'image':
      return { label: 'Hình ảnh', Icon: ImageIcon };
    case 'archive':
      return { label: 'Tệp nén tài liệu', Icon: Archive };
    case 'link':
      return { label: 'Tài liệu', Icon: FileText };
    case 'video':
    default:
      return { label: 'Video bài giảng', Icon: PlayCircle };
  }
}

function CourseTreeNode({
  node,
  courseId,
  completedIds,
  isLessonUnlocked,
  hasAccess,
  depth = 0,
}: {
  node: any;
  courseId: string;
  completedIds: Set<string>;
  isLessonUnlocked: (id: string) => boolean;
  hasAccess: boolean;
  depth?: number;
}) {
  const [isFolderOpen, setIsFolderOpen] = useState(true);
  const isFolder = isNodeFolder(node);

  if (isFolder) {
    const lessonCount = countLessonsRecursive(node);
    return (
      <div className="space-y-2">
        <div
          onClick={() => setIsFolderOpen(!isFolderOpen)}
          className="flex items-center justify-between p-3 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 cursor-pointer transition-colors select-none"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {isFolderOpen ? (
              <ChevronDown className="w-4 h-4 text-amber-500 shrink-0" />
            ) : (
              <ChevronRight className="w-4 h-4 text-amber-500 shrink-0" />
            )}
            <Folder className="w-4 h-4 text-amber-500 fill-amber-500/20 shrink-0" />
            <span className="text-xs sm:text-sm font-semibold text-slate-800 truncate">
              {node.title}
            </span>
          </div>
          <span className="text-[11px] font-mono text-slate-500 shrink-0 ml-2">
            {lessonCount} bài
          </span>
        </div>

        {isFolderOpen && node.children && (
          <div className="border-l border-slate-200 ml-3.5 pl-3.5 space-y-2 pt-1 pb-1">
            {node.children.map((child: any) => (
              <CourseTreeNode
                key={child.id}
                node={child}
                courseId={courseId}
                completedIds={completedIds}
                isLessonUnlocked={isLessonUnlocked}
                hasAccess={hasAccess}
                depth={depth + 1}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  const isDone = completedIds.has(String(node.id));
  const isPreview = Boolean(node.isFreePreview);
  const canOpen = (hasAccess && isLessonUnlocked(String(node.id))) || (!hasAccess && isPreview);
  const { label: typeLabel, Icon: TypeIcon } = getFileTypeMeta(node.fileType);

  return (
    <div
      className={`flex items-center justify-between p-3 rounded-xl border transition-all gap-3 ${
        isDone
          ? 'bg-emerald-50/40 border-emerald-200 hover:bg-emerald-50'
          : canOpen
          ? 'bg-white border-slate-200 hover:border-blue-300 hover:bg-slate-50 shadow-2xs'
          : 'bg-slate-100/70 border-slate-200'
      }`}
    >
      <div className="flex items-center gap-3 min-w-0">
        {isDone ? (
          <div className="w-7 h-7 rounded-lg bg-emerald-100 border border-emerald-200 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
        ) : canOpen ? (
          <div className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0">
            <TypeIcon className="w-4 h-4 text-blue-600" />
          </div>
        ) : (
          <div className="w-7 h-7 rounded-lg bg-slate-200 border border-slate-300 flex items-center justify-center shrink-0">
            <Lock className="w-3.5 h-3.5 text-slate-500" />
          </div>
        )}

        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`text-xs sm:text-sm font-medium truncate ${
                isDone ? 'text-emerald-900' : canOpen ? 'text-slate-800' : 'text-slate-700'
              }`}
            >
              {node.title}
            </span>
            {isPreview && !hasAccess && (
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-700 border border-emerald-200">
                Học thử
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
            <span>{typeLabel}</span>
            {node.duration && <span>• {node.duration}</span>}
          </div>
        </div>
      </div>

      <div className="shrink-0">
        {canOpen ? (
          <Link href={`/watch/${courseId}/${node.id}`}>
            <Button
              variant={isDone ? 'outline' : 'primary'}
              size="sm"
              className={`h-8 px-3 text-xs font-semibold gap-1.5 ${
                isDone ? 'border-emerald-300 text-emerald-700 hover:bg-emerald-50' : ''
              }`}
            >
              <Play className="w-3 h-3 fill-current" />
              {isDone ? 'Xem lại' : !hasAccess && isPreview ? 'Học thử' : 'Học ngay'}
            </Button>
          </Link>
        ) : (
          <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-200/80 border border-slate-300 text-slate-700 text-xs font-medium select-none">
            <Lock className="w-3.5 h-3.5 text-slate-500" />
            <span className="hidden sm:inline">{hasAccess ? 'Khóa tuần tự' : 'Chưa mở khóa'}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function CourseDetailPage() {
  const params = useParams();
  const courseId = params.id as string;
  const { user, isAdmin } = useAuth();

  const [course, setCourse] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [contactPageUrl, setContactPageUrl] = useState('');
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const loadCourse = async () => {
    try {
      setLoading(true);
      const [res, cfgRes] = await Promise.all([
        fetch(`/api/courses/${courseId}`),
        fetch('/api/config/community'),
      ]);
      if (res.ok) setCourse(await res.json());
      if (cfgRes.ok) {
        const cfg = await cfgRes.json();
        setContactPageUrl(cfg.contactPageUrl || cfg.zaloUrl || cfg.telegramUrl || '');
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCourse();
  }, [courseId, user?.id]);

  const allLessons = useMemo(() => {
    if (!course) return [];
    const fromTree = extractLessonsFromTree(course.tree || []);
    return fromTree;
  }, [course]);

  const completedIds = useMemo(() => {
    const set = new Set<string>();
    for (const l of allLessons) {
      if (isLessonNodeCompleted(l)) set.add(String(l.id));
    }
    return set;
  }, [allLessons]);

  const hasAccess = Boolean(course?.hasAccess || course?.isFree);

  // Mở full tất cả bài học khi đã sở hữu hoặc là khóa Free; khi chưa sở hữu chỉ mở bài đầu tiên (Học thử)
  const isLessonUnlocked = (lessonId: string): boolean => {
    if (hasAccess) return true;
    return String(allLessons[0]?.id) === String(lessonId);
  };

  if (loading) {
    return (
      <div className="py-24 text-center text-xs text-slate-400">
        Đang tải thông tin khóa học...
      </div>
    );
  }

  if (!course) {
    return (
      <div className="p-8 text-center space-y-3">
        <p className="text-slate-800">Không tìm thấy khóa học</p>
        <Link href="/">
          <Button variant="secondary" size="sm">Quay lại trang chủ</Button>
        </Link>
      </div>
    );
  }

  const nextUpLesson =
    allLessons.find((l: any) => !completedIds.has(String(l.id)) && isLessonUnlocked(String(l.id))) ||
    allLessons[0];

  const whatYouWillLearn = safeParseJson<string[]>(course.whatYouWillLearn, []).filter(Boolean);
  const targetAudience = safeParseJson<string[]>(course.targetAudience, []).filter(Boolean);
  const requirements = safeParseJson<string[]>(course.requirements, []).filter(Boolean);
  const faqList = safeParseJson<{ q: string; a: string }[]>(course.faq, []).filter((f) => f?.q && f?.a);
  const materialsList = safeParseJson<{ title: string; url?: string }[]>(course.materials, []).filter((m) => m?.title);

  const discount = !course.isFree ? calcDiscountPercent(course.price, course.originalPrice) : 0;
  const updatedStr = course.updatedAt
    ? new Date(course.updatedAt).toLocaleDateString('vi-VN')
    : null;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 pb-24 lg:pb-12 animate-in fade-in duration-150">
      {/* Breadcrumb */}
      <nav className="text-xs text-slate-500 font-medium flex items-center gap-2 flex-wrap">
        <Link href="/" className="hover:text-slate-900">Trang chủ</Link>
        <span className="text-slate-300">/</span>
        <Link
          href={course.isFree ? '/' : '/paid-courses'}
          className="hover:text-slate-900"
        >
          {course.isFree ? 'Khóa học Free' : course.category}
        </Link>
        <span className="text-slate-300">/</span>
        <span className="text-slate-900 font-semibold truncate max-w-xs sm:max-w-md">
          {course.title}
        </span>
      </nav>

      {/* Main 2-column layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* Left Column: Course Info & Curriculum */}
        <div className="lg:col-span-8 space-y-6">
          {/* 1. Khu vực giới thiệu */}
          <div className="rounded-2xl bg-white border border-slate-200 p-6 sm:p-8 space-y-4 shadow-xs">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold uppercase tracking-wide bg-blue-50 text-blue-700 border border-blue-200">
                {course.category}
              </span>
              {course.level && (
                <span className="px-2.5 py-1 rounded-md text-[11px] font-medium bg-slate-100 text-slate-700">
                  {course.level}
                </span>
              )}
              {!course.isFree && hasAccess && (
                <span className="px-2.5 py-1 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Đã sở hữu
                </span>
              )}
            </div>

            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight leading-snug">
              {course.title}
            </h1>

            {course.description && (
              <p className="text-sm text-slate-600 leading-relaxed">{course.description}</p>
            )}

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-slate-600">
              <span className="flex items-center gap-1.5">
                <Folder className="w-4 h-4 text-amber-500" />
                <strong>{course.totalChapters || 0}</strong> chương
              </span>
              <span className="flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-blue-600" />
                <strong>{allLessons.length}</strong> bài giảng
              </span>
              {course.duration && course.duration !== '0h 00m' && (
                <span className="flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-slate-500" />
                  {course.duration}
                </span>
              )}
              {course.totalMaterials > 0 && (
                <span className="flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-indigo-600" />
                  <strong>{course.totalMaterials}</strong> tài liệu
                </span>
              )}
              {updatedStr && (
                <span className="flex items-center gap-1.5 text-slate-500">
                  <Calendar className="w-4 h-4" />
                  Cập nhật: {updatedStr}
                </span>
              )}
            </div>
          </div>

          {/* Bạn sẽ học được gì */}
          {whatYouWillLearn.length > 0 && (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-xs">
              <h2 className="text-base font-bold text-slate-900">Bạn sẽ học được gì</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {whatYouWillLearn.map((item, idx) => (
                  <div key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-700">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Phù hợp với ai & Yêu cầu */}
          {(targetAudience.length > 0 || requirements.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {targetAudience.length > 0 && (
                <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 shadow-xs">
                  <h3 className="text-sm font-bold text-slate-900">Khóa học phù hợp với ai</h3>
                  <ul className="space-y-2 text-xs text-slate-600">
                    {targetAudience.map((t, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-blue-600 font-bold">•</span>
                        <span>{t}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {requirements.length > 0 && (
                <div className="rounded-2xl bg-white border border-slate-200 p-5 space-y-3 shadow-xs">
                  <h3 className="text-sm font-bold text-slate-900">Yêu cầu trước khi học</h3>
                  <ul className="space-y-2 text-xs text-slate-600">
                    {requirements.map((r, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-blue-600 font-bold">•</span>
                        <span>{r}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Tài liệu đi kèm */}
          {materialsList.length > 0 && (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-3 shadow-xs">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <FileText className="w-4 h-4 text-blue-600" />
                Tài liệu đi kèm khóa học
              </h2>
              <div className="space-y-2">
                {materialsList.map((mat, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                  >
                    <span className="font-medium text-slate-800">{mat.title}</span>
                    {hasAccess && mat.url ? (
                      <a
                        href={mat.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-600 font-semibold hover:underline"
                      >
                        Mở tài liệu
                      </a>
                    ) : (
                      <span className="text-slate-400 flex items-center gap-1">
                        <Lock className="w-3 h-3" /> Có sẵn sau khi sở hữu
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 4. Nội dung chương trình học */}
          <div className="rounded-2xl bg-white border border-slate-200 p-5 sm:p-7 space-y-5 shadow-xs">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <BookOpen className="w-5 h-5 text-blue-600" />
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Nội Dung Chương Trình Học
                </h2>
              </div>
              <span className="px-3 py-1 rounded-full text-xs font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                {allLessons.length} bài học
              </span>
            </div>

            {!user && (
              <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 flex items-start gap-3 text-xs text-blue-900">
                <Lock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <span>
                  Vui lòng đăng nhập tài khoản Google để vào học và lưu tiến độ học tập cá nhân.
                </span>
              </div>
            )}

            <div className="space-y-3">
              {course.tree?.map((item: any) => (
                <CourseTreeNode
                  key={item.id}
                  node={item}
                  courseId={course.id}
                  completedIds={completedIds}
                  isLessonUnlocked={isLessonUnlocked}
                  hasAccess={hasAccess}
                />
              ))}
            </div>
          </div>

          {/* FAQ */}
          {faqList.length > 0 && (
            <div className="rounded-2xl bg-white border border-slate-200 p-6 space-y-4 shadow-xs">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-blue-600" />
                Câu hỏi thường gặp
              </h2>
              <div className="space-y-2">
                {faqList.map((f, idx) => (
                  <div key={idx} className="border border-slate-200 rounded-xl overflow-hidden">
                    <button
                      onClick={() => setOpenFaqIdx(openFaqIdx === idx ? null : idx)}
                      className="w-full p-3.5 text-left text-xs sm:text-sm font-semibold text-slate-900 flex items-center justify-between bg-slate-50 hover:bg-slate-100 cursor-pointer"
                    >
                      <span>{f.q}</span>
                      {openFaqIdx === idx ? (
                        <ChevronDown className="w-4 h-4 text-slate-500" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-500" />
                      )}
                    </button>
                    {openFaqIdx === idx && (
                      <div className="p-3.5 text-xs text-slate-600 leading-relaxed bg-white border-t border-slate-100">
                        {f.a}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Khóa học liên quan */}
          {Array.isArray(course.relatedCourses) && course.relatedCourses.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-base font-bold text-slate-900">Khóa học liên quan</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                {course.relatedCourses.map((rc: any) => (
                  <Link
                    key={rc.id}
                    href={`/courses/${rc.id}`}
                    className="bg-white border border-slate-200 hover:border-blue-300 rounded-xl overflow-hidden shadow-2xs transition-all group"
                  >
                    <div className="aspect-video bg-slate-100 overflow-hidden">
                      <img
                        src={rc.thumbnail}
                        alt={rc.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    </div>
                    <div className="p-3 space-y-1">
                      <span className="text-[10px] font-mono text-blue-600 font-semibold">
                        {rc.category}
                      </span>
                      <h4 className="text-xs font-bold text-slate-900 line-clamp-2">{rc.title}</h4>
                      <p className="text-xs font-bold text-slate-800">
                        {rc.isFree ? 'Miễn phí' : formatVnd(rc.price)}
                      </p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Sticky Purchase / Learn Sidebar */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            {/* Ảnh đại diện 16:9 */}
            <div className="aspect-video bg-slate-100 relative overflow-hidden">
              <img
                src={course.thumbnail}
                alt={course.title}
                className="w-full h-full object-cover"
              />
              {discount > 0 && !hasAccess && (
                <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold shadow-xs">
                  Giảm {discount}%
                </span>
              )}
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              {/* Giá bán */}
              <div>
                {course.isFree ? (
                  <div className="flex items-center gap-2">
                    <span className="text-2xl font-bold text-emerald-600">Miễn phí</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      KHÓA HỌC FREE
                    </span>
                  </div>
                ) : (
                  <div className="flex items-baseline gap-2.5 flex-wrap">
                    <span className="text-2xl font-bold text-slate-900">
                      {formatVnd(course.price)}
                    </span>
                    {course.originalPrice && course.originalPrice > course.price && (
                      <span className="text-sm text-slate-400 line-through">
                        {formatVnd(course.originalPrice)}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Nút hành động chính */}
              {hasAccess ? (
                nextUpLesson && (
                  <Link href={`/watch/${course.id}/${nextUpLesson.id}`} className="block">
                    <Button variant="primary" size="lg" className="w-full gap-2 font-semibold shadow-sm">
                      <Play className="w-4 h-4 fill-current" />
                      {completedIds.size > 0 ? 'Tiếp tục học ngay' : 'Vào học ngay'}
                    </Button>
                  </Link>
                )
              ) : (
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() =>
                    openAdminContactMessage(
                      contactPageUrl,
                      course.title,
                      formatVnd(course.price),
                      user?.email
                    )
                  }
                  className="w-full gap-2 font-semibold shadow-sm bg-blue-600 hover:bg-blue-700"
                >
                  <MessageCircle className="w-4 h-4" />
                  Liên hệ Admin để mở khóa
                </Button>
              )}

              {isAdmin && (
                <Link href={`/admin/courses/${course.id}`} className="block">
                  <Button variant="outline" size="sm" className="w-full text-xs">
                    Chỉnh sửa chương trình học (Admin)
                  </Button>
                </Link>
              )}

              {/* Thông tin thực tế về khóa học */}
              <div className="pt-4 border-t border-slate-100 space-y-2.5 text-xs text-slate-600">
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Học trực tiếp trên website (Google Drive Player)</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <MonitorSmartphone className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Hỗ trợ máy tính, tablet và điện thoại</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Tài liệu đính kèm & ghi chú bài học</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Lưu tiến độ học tập cá nhân tự động</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>{course.accessPolicy || 'Truy cập trọn đời trên website'}</span>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Mobile Fixed Bottom Action Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-4 py-3 flex items-center justify-between gap-3 shadow-lg">
        <div>
          <p className="text-[11px] text-slate-500">Học phí</p>
          <p className="text-base font-bold text-slate-900">
            {course.isFree ? 'Miễn phí' : formatVnd(course.price)}
          </p>
        </div>

        {hasAccess ? (
          nextUpLesson && (
            <Link href={`/watch/${course.id}/${nextUpLesson.id}`}>
              <Button variant="primary" size="md" className="gap-1.5 font-semibold px-5">
                <Play className="w-4 h-4 fill-current" />
                {completedIds.size > 0 ? 'Tiếp tục học' : 'Vào học ngay'}
              </Button>
            </Link>
          )
        ) : (
          <Button
            variant="primary"
            size="md"
            onClick={() =>
              openAdminContactMessage(
                contactPageUrl,
                course.title,
                formatVnd(course.price),
                user?.email
              )
            }
            className="gap-1.5 font-semibold px-4"
          >
            <MessageCircle className="w-4 h-4" />
            Liên hệ mở khóa
          </Button>
        )}
      </div>
    </div>
  );
}
