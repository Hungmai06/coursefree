'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  ChevronLeft,
  Plus,
  Trash2,
  Save,
  PlayCircle,
  Layers,
  Settings,
  ExternalLink,
  Check,
  GripVertical,
  Star,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/lib/auth';

interface LessonItem {
  id: string;
  type: 'lesson';
  title: string;
  url: string;
  duration: string;
  isFreePreview?: boolean;
  fileType?: string | null;
}

interface ChapterItem {
  id: string;
  type: 'chapter' | 'folder' | 'lesson';
  title: string;
  url?: string;
  duration?: string;
  isFreePreview?: boolean;
  fileType?: string | null;
  children?: any[];
}

export default function EditCourseCurriculumPage() {
  const params = useParams();
  const router = useRouter();
  const courseId = params.id as string;
  const { isAdmin } = useAuth();

  const [course, setCourse] = useState<any>(null);
  const [chapters, setChapters] = useState<ChapterItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [showMetaEdit, setShowMetaEdit] = useState(false);
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [categoriesList, setCategoriesList] = useState<string[]>(['Lập trình', 'Ngoại ngữ', 'Thiết kế']);
  const [dragState, setDragState] = useState<{
    kind: 'root' | 'lesson';
    rootId?: string;
    lessonId?: string;
    fromChapId?: string;
  } | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const [res, catRes] = await Promise.all([
          fetch(`/api/courses/${courseId}`),
          fetch('/api/categories'),
        ]);

        if (catRes.ok) {
          const catsData = await catRes.json();
          const names = catsData.map((c: any) => c.name).filter((n: string) => n && n !== 'Tất cả');
          setCategoriesList(Array.from(new Set(['Lập trình', 'Ngoại ngữ', 'Thiết kế', ...names])));
        }

        if (res.ok) {
          const data = await res.json();
          setCourse(data);
          setChapters(data.tree || []);
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [courseId]);

  // Thêm chương mới
  const addChapter = () => {
    const newChap: ChapterItem = {
      id: `chap_${Date.now()}`,
      type: 'chapter',
      title: `Chương ${chapters.length + 1}: Tiêu đề chương mới`,
      children: [],
    };
    setChapters([...chapters, newChap]);
  };

  // Xóa chương
  const removeChapter = (chapId: string) => {
    if (!confirm('Xóa chương này và toàn bộ bài học bên trong?')) return;
    setChapters(chapters.filter((c) => c.id !== chapId));
  };

  // Sửa tiêu đề chương
  const updateChapterTitle = (chapId: string, title: string) => {
    setChapters(
      chapters.map((c) => (c.id === chapId ? { ...c, title } : c))
    );
  };

  // Thêm bài học vào chương
  const addLesson = (chapId: string) => {
    setChapters(
      chapters.map((c) => {
        if (c.id !== chapId) return c;
        const list = c.children || [];
        const newLesson: LessonItem = {
          id: `les_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
          type: 'lesson',
          title: `Bài ${list.length + 1}: Tên bài học mới`,
          url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
          duration: '10:00',
        };
        return {
          ...c,
          children: [...list, newLesson],
        };
      })
    );
  };

  // Sửa bài học (hỗ trợ cả bài ở cấp gốc và bài trong chương)
  const updateLesson = (
    chapId: string | null,
    lessonId: string,
    field: 'title' | 'url' | 'duration',
    val: string
  ) => {
    if (chapId === null) {
      setChapters(
        chapters.map((c) => (c.id === lessonId ? { ...c, [field]: val } : c))
      );
      return;
    }
    setChapters(
      chapters.map((c) => {
        if (c.id !== chapId) return c;
        return {
          ...c,
          children: (c.children || []).map((l) =>
            l.id === lessonId ? { ...l, [field]: val } : l
          ),
        };
      })
    );
  };

  // Xóa bài học
  const removeLesson = (chapId: string | null, lessonId: string) => {
    if (chapId === null) {
      setChapters(chapters.filter((c) => c.id !== lessonId));
      return;
    }
    setChapters(
      chapters.map((c) => {
        if (c.id !== chapId) return c;
        return {
          ...c,
          children: (c.children || []).filter((l) => l.id !== lessonId),
        };
      })
    );
  };

  // Chỉ định 1 video làm Học thử và đưa lên đầu danh sách (trước Chương 1)
  const setLessonAsTopPreview = (fromChapId: string | null, lessonId: string) => {
    let targetLesson: any = null;
    const clearAndExtract = (items: any[]): any[] => {
      const out: any[] = [];
      for (const it of items) {
        if (it.id === lessonId && it.type === 'lesson') {
          targetLesson = { ...it, isFreePreview: true };
          continue;
        }
        out.push({
          ...it,
          isFreePreview: false,
          ...(Array.isArray(it.children) ? { children: clearAndExtract(it.children) } : {}),
        });
      }
      return out;
    };

    const cleaned = clearAndExtract(chapters);
    if (!targetLesson) return;
    setChapters([targetLesson, ...cleaned]);
  };

  // Kéo thả sắp xếp lại Chương/mục gốc hoặc Bài học (cùng chương hoặc khác chương)
  const handleDropOnRoot = (targetRootId: string) => {
    if (!dragState) return;
    if (dragState.kind === 'root' && dragState.rootId && dragState.rootId !== targetRootId) {
      const copy = [...chapters];
      const fromIdx = copy.findIndex((c) => c.id === dragState.rootId);
      const toIdx = copy.findIndex((c) => c.id === targetRootId);
      if (fromIdx !== -1 && toIdx !== -1) {
        const [moved] = copy.splice(fromIdx, 1);
        copy.splice(toIdx, 0, moved);
        setChapters(copy);
      }
    } else if (dragState.kind === 'lesson' && dragState.lessonId) {
      // Kéo bài học thả vào header của một chương -> chuyển bài học vào chương đó
      const targetChap = chapters.find((c) => c.id === targetRootId);
      if (targetChap && targetChap.type !== 'lesson') {
        let movedLesson: any = null;
        const removed = chapters.map((c) => {
          if (c.id === dragState.lessonId && c.type === 'lesson') {
            movedLesson = c;
            return null;
          }
          if (Array.isArray(c.children)) {
            const found = c.children.find((l) => l.id === dragState.lessonId);
            if (found) movedLesson = found;
            return { ...c, children: c.children.filter((l) => l.id !== dragState.lessonId) };
          }
          return c;
        }).filter(Boolean) as ChapterItem[];

        if (movedLesson) {
          setChapters(
            removed.map((c) =>
              c.id === targetRootId
                ? { ...c, children: [...(c.children || []), movedLesson] }
                : c
            )
          );
        }
      }
    }
    setDragState(null);
    setDragOverId(null);
  };

  const handleDropOnLesson = (targetChapId: string, targetLessonId: string) => {
    if (!dragState || dragState.kind !== 'lesson' || !dragState.lessonId) return;
    if (dragState.lessonId === targetLessonId) {
      setDragState(null);
      setDragOverId(null);
      return;
    }

    let movedLesson: any = null;
    const withoutSource = chapters
      .map((c) => {
        if (c.id === dragState.lessonId && c.type === 'lesson') {
          movedLesson = c;
          return null;
        }
        if (Array.isArray(c.children)) {
          const found = c.children.find((l) => l.id === dragState.lessonId);
          if (found) movedLesson = found;
          return { ...c, children: c.children.filter((l) => l.id !== dragState.lessonId) };
        }
        return c;
      })
      .filter(Boolean) as ChapterItem[];

    if (!movedLesson) return;

    setChapters(
      withoutSource.map((c) => {
        if (c.id !== targetChapId) return c;
        const list = [...(c.children || [])];
        const insertIdx = list.findIndex((l) => l.id === targetLessonId);
        if (insertIdx === -1) list.push(movedLesson);
        else list.splice(insertIdx, 0, movedLesson);
        return { ...c, children: list };
      })
    );
    setDragState(null);
    setDragOverId(null);
  };

  // Lưu cây bài học và thông tin khóa học vào backend
  const handleSaveAll = async () => {
    try {
      setIsSaving(true);
      // Lưu thông tin khóa học
      await fetch(`/api/courses/${courseId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: course.title,
          category: course.category,
        }),
      });

      // Lưu cây chương và bài học
      const res = await fetch(`/api/courses/${courseId}/nodes`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tree: chapters }),
      });

      if (res.ok) {
        setSaveSuccess(true);
        setTimeout(() => setSaveSuccess(false), 2500);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsSaving(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="p-8 max-w-md mx-auto my-16 bg-white border border-slate-200 rounded-2xl text-center space-y-3 shadow-xs">
        <h2 className="text-base font-bold text-slate-900">Yêu Cầu Quyền Quản Trị (Admin)</h2>
        <p className="text-xs text-slate-600">
          Chỉ tài khoản <strong>maivanhung0604@gmail.com</strong> mới có quyền chỉnh sửa nội dung khóa học.
        </p>
        <Link href="/">
          <Button variant="secondary" size="sm" className="mt-2">Quay lại Trang chủ</Button>
        </Link>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="py-24 text-center text-xs text-[#71717A]">
        Đang tải trình chỉnh sửa...
      </div>
    );
  }

  return (
    <div className="p-6 lg:p-8 max-w-4xl mx-auto space-y-6 animate-in fade-in duration-150 text-slate-900">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/admin"
            className="p-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-base lg:text-lg font-bold text-slate-900 truncate max-w-md">
              {course?.title}
            </h1>
            <p className="text-xs text-slate-500">
              Quản trị chương mục & video bài học
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Link href={`/courses/${courseId}`} target="_blank">
            <Button variant="outline" size="sm" className="h-8 gap-1.5 text-xs font-semibold shadow-xs">
              <ExternalLink className="w-3.5 h-3.5" />
              Xem trang học
            </Button>
          </Link>

          {saveSuccess && (
            <span className="text-xs font-mono text-emerald-600 flex items-center gap-1 font-semibold">
              <Check className="w-3.5 h-3.5" /> Đã lưu
            </span>
          )}

          <Button
            variant="primary"
            size="sm"
            onClick={handleSaveAll}
            disabled={isSaving}
            className="gap-1.5 h-8 text-xs font-semibold shadow-xs"
          >
            <Save className="w-3.5 h-3.5" />
            {isSaving ? 'Đang lưu...' : 'Lưu Tất Cả'}
          </Button>
        </div>
      </div>

      {/* Thông tin khóa học (Tiêu đề & Danh mục) */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 shadow-xs">
        <div
          onClick={() => setShowMetaEdit(!showMetaEdit)}
          className="flex items-center justify-between cursor-pointer select-none"
        >
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-blue-600" />
            <span className="text-xs font-bold text-slate-900">
              Cài đặt Tên khóa học & Danh mục
            </span>
          </div>
          <span className="text-[11px] text-blue-600 font-semibold">
            {showMetaEdit ? 'Thu gọn' : 'Chỉnh sửa'}
          </span>
        </div>

        {showMetaEdit && (
          <div className="pt-3 border-t border-slate-100 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-600 mb-1 font-semibold">Tên khóa học</label>
                <input
                  type="text"
                  value={course.title}
                  onChange={(e) => setCourse({ ...course, title: e.target.value })}
                  className="w-full h-8 bg-slate-50 border border-slate-200 rounded-lg px-2.5 text-slate-900 focus:bg-white focus:border-blue-500 outline-none transition-all"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-slate-600 font-semibold">Danh mục</label>
                  <button
                    type="button"
                    onClick={() => setIsCustomCategory(!isCustomCategory)}
                    className="text-[11px] text-blue-600 hover:underline cursor-pointer font-medium"
                  >
                    {isCustomCategory ? '← Chọn từ danh sách' : '+ Nhập danh mục mới'}
                  </button>
                </div>

                {isCustomCategory ? (
                  <input
                    type="text"
                    value={course.category}
                    onChange={(e) => setCourse({ ...course, category: e.target.value })}
                    placeholder="Nhập tên danh mục mới..."
                    className="w-full h-8 bg-slate-50 border border-blue-500 rounded-lg px-2.5 text-slate-900 focus:bg-white focus:ring-1 focus:ring-blue-500 outline-none transition-all"
                  />
                ) : (
                  <select
                    value={course.category}
                    onChange={(e) => setCourse({ ...course, category: e.target.value })}
                    className="w-full h-8 bg-slate-50 border border-slate-200 rounded-lg px-2 text-slate-900 focus:bg-white focus:border-blue-500 outline-none cursor-pointer transition-all"
                  >
                    {categoriesList.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Chapters & Lessons Editor */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="text-xs font-mono uppercase text-slate-500 tracking-wider font-semibold">
              Cấu Trúc Chương &amp; Bài Học Video ({chapters.filter((c) => c.type !== 'lesson').length} chương)
            </span>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Kéo biểu tượng <span className="font-semibold text-slate-600">⋮⋮</span> để di chuyển thứ tự chương hoặc kéo bài học giữa các chương. Bấm <span className="font-semibold text-emerald-600">★</span> để chọn làm Video Học Thử đầu danh sách.
            </p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={addChapter}
            className="h-7 text-xs gap-1 font-semibold"
          >
            <Plus className="w-3.5 h-3.5 text-blue-600" />
            Thêm Chương
          </Button>
        </div>

        {chapters.map((chap) => {
          if (chap.type === 'lesson') {
            return (
              <div
                key={chap.id}
                draggable
                onDragStart={() => setDragState({ kind: 'root', rootId: chap.id })}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverId(chap.id);
                }}
                onDragLeave={() => setDragOverId(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropOnRoot(chap.id);
                }}
                onDragEnd={() => {
                  setDragState(null);
                  setDragOverId(null);
                }}
                className={`bg-emerald-50/70 border rounded-xl p-3 flex flex-col sm:flex-row items-start sm:items-center gap-2 text-xs shadow-xs transition-all ${
                  dragOverId === chap.id ? 'border-blue-500 ring-2 ring-blue-200' : 'border-emerald-200'
                }`}
              >
                <span className="cursor-grab active:cursor-grabbing text-emerald-600/70 hover:text-emerald-700 shrink-0" title="Kéo để di chuyển">
                  <GripVertical className="w-4 h-4" />
                </span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px] font-bold shrink-0">
                  Học thử
                </span>
                <input
                  type="text"
                  value={chap.title}
                  onChange={(e) => updateLesson(null, chap.id, 'title', e.target.value)}
                  placeholder="Tên video học thử"
                  className="bg-white border border-emerald-200 rounded-md px-2 py-1 text-slate-900 flex-1 outline-none focus:border-blue-500 font-semibold"
                />
                <input
                  type="text"
                  value={chap.url || ''}
                  onChange={(e) => updateLesson(null, chap.id, 'url', e.target.value)}
                  placeholder="Link video (MP4 hoặc Drive)"
                  className="bg-white border border-emerald-200 rounded-md px-2 py-1 text-slate-900 font-mono flex-1 outline-none focus:border-blue-500"
                />
                <input
                  type="text"
                  value={chap.duration || ''}
                  onChange={(e) => updateLesson(null, chap.id, 'duration', e.target.value)}
                  placeholder="Thời lượng"
                  className="bg-white border border-emerald-200 rounded-md px-2 py-1 text-slate-900 font-mono w-24 outline-none focus:border-blue-500"
                />
                <button
                  onClick={() => removeLesson(null, chap.id)}
                  className="p-1 text-slate-400 hover:text-rose-600 shrink-0 transition-colors cursor-pointer"
                  title="Xóa video học thử"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          }

          const chapLessons = chap.children || [];
          return (
          <div
            key={chap.id}
            draggable
            onDragStart={(e) => {
              e.stopPropagation();
              setDragState({ kind: 'root', rootId: chap.id });
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOverId(chap.id);
            }}
            onDragLeave={() => setDragOverId(null)}
            onDrop={(e) => {
              e.preventDefault();
              handleDropOnRoot(chap.id);
            }}
            onDragEnd={() => {
              setDragState(null);
              setDragOverId(null);
            }}
            className={`bg-white border rounded-xl p-4 space-y-3 shadow-xs transition-all ${
              dragOverId === chap.id ? 'border-blue-500 ring-2 ring-blue-200' : 'border-slate-200'
            }`}
          >
            {/* Chapter Header */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-1">
                <span className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600 shrink-0" title="Kéo để đổi thứ tự chương">
                  <GripVertical className="w-4 h-4" />
                </span>
                <Layers className="w-4 h-4 text-blue-600 shrink-0" />
                <input
                  type="text"
                  value={chap.title}
                  onChange={(e) => updateChapterTitle(chap.id, e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1 text-xs text-slate-900 font-bold flex-1 outline-none focus:bg-white focus:border-blue-500 transition-all"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => addLesson(chap.id)}
                  className="h-7 text-xs gap-1 font-semibold"
                >
                  <Plus className="w-3 h-3 text-blue-600" />
                  Thêm bài học
                </Button>
                <button
                  onClick={() => removeChapter(chap.id)}
                  className="p-1.5 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                  title="Xóa chương"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Lessons List in Chapter */}
            <div className="space-y-2 pt-1 pl-4 border-l border-slate-200">
              {chapLessons.length === 0 ? (
                <p className="text-[11px] text-slate-400 italic py-1">
                  Chương này chưa có bài học. Bấm &quot;+ Thêm bài học&quot; hoặc kéo bài học vào đây.
                </p>
              ) : (
                chapLessons.map((lesson: any) => (
                  <div
                    key={lesson.id}
                    draggable
                    onDragStart={(e) => {
                      e.stopPropagation();
                      setDragState({ kind: 'lesson', lessonId: lesson.id, fromChapId: chap.id });
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setDragOverId(lesson.id);
                    }}
                    onDragLeave={(e) => {
                      e.stopPropagation();
                      setDragOverId(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleDropOnLesson(chap.id, lesson.id);
                    }}
                    onDragEnd={() => {
                      setDragState(null);
                      setDragOverId(null);
                    }}
                    className={`bg-slate-50 border rounded-lg p-2.5 flex flex-col sm:flex-row items-start sm:items-center gap-2 text-xs transition-all ${
                      dragOverId === lesson.id ? 'border-blue-500 ring-2 ring-blue-200 bg-blue-50/30' : 'border-slate-200'
                    }`}
                  >
                    <span className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-slate-600 shrink-0" title="Kéo để di chuyển bài học">
                      <GripVertical className="w-4 h-4" />
                    </span>

                    <PlayCircle className="w-4 h-4 text-slate-400 shrink-0 hidden sm:block" />

                    <input
                      type="text"
                      value={lesson.title}
                      onChange={(e) =>
                        updateLesson(chap.id, lesson.id, 'title', e.target.value)
                      }
                      placeholder="Tên bài học"
                      className="bg-white border border-slate-200 rounded-md px-2 py-1 text-slate-900 flex-1 outline-none focus:border-blue-500 font-medium"
                    />

                    <input
                      type="text"
                      value={lesson.url || ''}
                      onChange={(e) =>
                        updateLesson(chap.id, lesson.id, 'url', e.target.value)
                      }
                      placeholder="Link video (MP4 hoặc YouTube)"
                      className="bg-white border border-slate-200 rounded-md px-2 py-1 text-slate-900 font-mono flex-1 outline-none focus:border-blue-500"
                    />

                    <input
                      type="text"
                      value={lesson.duration || ''}
                      onChange={(e) =>
                        updateLesson(chap.id, lesson.id, 'duration', e.target.value)
                      }
                      placeholder="Thời lượng (12:30)"
                      className="bg-white border border-slate-200 rounded-md px-2 py-1 text-slate-900 font-mono w-24 outline-none focus:border-blue-500"
                    />

                    <button
                      type="button"
                      onClick={() => setLessonAsTopPreview(chap.id, lesson.id)}
                      className={`p-1 rounded transition-colors cursor-pointer shrink-0 ${
                        lesson.isFreePreview
                          ? 'text-emerald-600 bg-emerald-50'
                          : 'text-slate-400 hover:text-emerald-600'
                      }`}
                      title="Chỉ định làm Video Học Thử & đưa lên đầu trước nội dung gốc"
                    >
                      <Star className={`w-3.5 h-3.5 ${lesson.isFreePreview ? 'fill-emerald-600' : ''}`} />
                    </button>

                    <button
                      onClick={() => removeLesson(chap.id, lesson.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 shrink-0 self-end sm:self-auto transition-colors cursor-pointer"
                      title="Xóa bài học"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
          );
        })}
      </div>
    </div>
  );
}
