'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
  Play,
  ArrowRight,
  Search,
  Package,
  MessageCircle,
  CheckCircle2,
  BookOpen,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { CourseCard } from '@/components/course/CourseCard';
import { CommunityStatsBar } from '@/components/course/CommunityStatsBar';
import { CourseWithStats, ComboPackage } from '@/lib/types';
import { useAuth } from '@/lib/auth';
import { useDialog } from '@/components/ui/DialogProvider';
import { Button } from '@/components/ui/Button';
import { formatVnd, calcDiscountPercent, openAdminContactMessage } from '@/lib/utils';

export default function DashboardPage() {
  const { user } = useAuth();
  const { showAlert } = useDialog();
  const [courses, setCourses] = useState<CourseWithStats[]>([]);
  const [combos, setCombos] = useState<ComboPackage[]>([]);
  const [categories, setCategories] = useState<{ name: string; count: number }[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>('Tất cả');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCourses, setTotalCourses] = useState(0);
  const [loading, setLoading] = useState(true);
  const [lastLearningItem, setLastLearningItem] = useState<any>(null);
  const [contactPageUrl, setContactPageUrl] = useState('');

  useEffect(() => {
    setPage(1);
  }, [activeCategory, search]);

  useEffect(() => {
    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        const [cRes, catRes, comboRes, cfgRes] = await Promise.all([
          fetch(
            `/api/courses?mode=all&category=${encodeURIComponent(
              activeCategory
            )}&search=${encodeURIComponent(search)}&page=${page}&limit=12&paginated=1`
          ),
          fetch('/api/categories?mode=all'),
          fetch('/api/combos'),
          fetch('/api/config/community'),
        ]);

        if (cRes.ok) {
          const data = await cRes.json();
          if (Array.isArray(data)) {
            setCourses(data);
            setTotalPages(1);
            setTotalCourses(data.length);
          } else {
            setCourses(data.items || []);
            setTotalPages(data.totalPages || 1);
            setTotalCourses(data.total || 0);
          }
        }
        if (catRes.ok) setCategories(await catRes.json());
        if (comboRes.ok) setCombos(await comboRes.json());
        if (cfgRes.ok) {
          const cfg = await cfgRes.json();
          setContactPageUrl(cfg.contactPageUrl || cfg.zaloUrl || cfg.telegramUrl || '');
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [activeCategory, search, page, user?.id]);

  // Tải nhật ký học tập gần nhất của user đã đăng nhập
  useEffect(() => {
    async function loadUserHistory() {
      if (!user?.id) {
        setLastLearningItem(null);
        return;
      }
      try {
        const res = await fetch('/api/user/history');
        if (res.ok) {
          const data = await res.json();
          setLastLearningItem(data.lastLesson || null);
        }
      } catch (e) {
        console.error(e);
      }
    }
    loadUserHistory();
  }, [user?.id]);

  const handleContactUnlock = (title: string, price: number) => {
    openAdminContactMessage(
      contactPageUrl,
      title,
      formatVnd(price),
      user?.email,
      (msg) => showAlert({ title: 'Liên hệ Admin', message: msg, variant: 'info' })
    );
  };

  return (
    <div className="p-6 lg:p-8 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-150">
      {/* Cộng đồng Zalo & Telegram */}
      <CommunityStatsBar />

      {/* Banner Tiếp Tục Học Tập / Nhật Ký Học Của Bạn */}
      {lastLearningItem && (
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4 animate-in fade-in">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Play className="w-5 h-5 fill-current ml-0.5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="text-[10px] font-mono uppercase bg-blue-600 text-white px-2 py-0.5 rounded font-bold tracking-wide">
                  NHẬT KÝ HỌC GẦN NHẤT
                </span>
                <span className="text-xs text-blue-700 font-medium truncate">
                  {lastLearningItem.courseTitle}
                </span>
              </div>
              <h2 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {lastLearningItem.lessonTitle}
              </h2>
            </div>
          </div>

          <Link href={`/watch/${lastLearningItem.courseId}/${lastLearningItem.lessonId}`}>
            <button className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm flex items-center gap-2 shadow-xs transition-all hover:scale-105 shrink-0 cursor-pointer">
              <span>Tiếp tục học ngay</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </Link>
        </div>
      )}

      {/* Header Thư Viện Khóa Học & Tìm kiếm */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div>
            <h1 className="text-xl lg:text-2xl font-bold tracking-tight text-slate-900">
              Thư Viện Khóa Học
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Đa dạng lĩnh vực: Kế toán, Marketing, Kinh doanh, Lập trình, AI, Ngoại ngữ, Thiết kế & Tin học văn phòng
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên khóa học..."
              className="w-full h-9 bg-white border border-slate-200 rounded-xl pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 shadow-xs"
            />
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {categories.map((c) => {
            const isActive = activeCategory === c.name;
            return (
              <button
                key={c.name}
                onClick={() => setActiveCategory(c.name)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer shrink-0 flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-blue-600 text-white font-semibold shadow-xs'
                    : 'bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 border border-slate-200 shadow-xs'
                }`}
              >
                <span>{c.name}</span>
                <span
                  className={`text-[10px] font-mono px-1.5 rounded ${
                    isActive ? 'bg-blue-500 text-white' : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {c.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Combo Khóa Học Tiết Kiệm (nếu có) */}
      {combos.length > 0 && activeCategory === 'Tất cả' && !search && (
        <section className="space-y-4">
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5 text-blue-600" />
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              Combo Khóa Học Tiết Kiệm
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {combos.map((combo) => {
              const discount = calcDiscountPercent(combo.price, combo.originalPrice);
              return (
                <div
                  key={combo.id}
                  className="bg-white border border-blue-200 hover:border-blue-400 hover:shadow-md rounded-2xl overflow-hidden shadow-xs flex flex-col justify-between transition-all group"
                >
                  <div>
                    <Link
                      href={`/combos/${combo.id}`}
                      className="relative block aspect-video bg-slate-100 overflow-hidden"
                    >
                      <img
                        src={
                          combo.thumbnail ||
                          'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=80'
                        }
                        alt={combo.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg text-[10px] font-mono font-bold bg-blue-600 text-white shadow-xs">
                        COMBO {combo.courses.length} KHÓA
                      </span>
                      {discount > 0 && (
                        <span className="absolute top-3 right-3 px-2 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-bold shadow-xs">
                          -{discount}%
                        </span>
                      )}
                    </Link>

                    <div className="p-4 space-y-2.5">
                      <Link href={`/combos/${combo.id}`}>
                        <h3 className="text-sm font-bold text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-2">
                          {combo.title}
                        </h3>
                      </Link>

                      {combo.description && (
                        <p className="text-xs text-slate-500 line-clamp-2">{combo.description}</p>
                      )}

                      <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-mono pt-1">
                        <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                        <span>{combo.courses.length} khóa học</span>
                      </div>
                    </div>
                  </div>

                  <div className="px-4 py-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2">
                      <span className="text-base font-bold text-blue-600">
                        {formatVnd(combo.price)}
                      </span>
                      {combo.originalPrice && combo.originalPrice > combo.price && (
                        <span className="text-xs text-slate-400 line-through">
                          {formatVnd(combo.originalPrice)}
                        </span>
                      )}
                    </div>

                    {combo.isOwned ? (
                      <Link href="/my-courses">
                        <Button variant="secondary" size="sm" className="gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Vào học
                        </Button>
                      </Link>
                    ) : (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleContactUnlock(`Combo: ${combo.title}`, combo.price)}
                        className="gap-1.5 text-xs font-semibold"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        Mở khóa Combo
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Courses Grid */}
      {loading ? (
        <div className="py-20 text-center text-xs text-slate-400">
          Đang tải danh sách khóa học...
        </div>
      ) : courses.length === 0 ? (
        <div className="py-16 text-center border border-dashed border-slate-200 bg-white rounded-xl p-6">
          <p className="text-sm text-slate-800 font-medium">Chưa có khóa học nào trong danh mục này</p>
          <p className="text-xs text-slate-400 mt-1">Vui lòng chọn danh mục khác hoặc tạo khóa học mới từ trang Admin.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {courses.map((course) => (
              <CourseCard
                key={course.id}
                course={course}
                onBuyClick={(c) => handleContactUnlock(c.title, c.price)}
              />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-200">
              <span className="text-xs text-slate-500">
                Trang <strong className="text-slate-900">{page}</strong> / {totalPages} • Tổng{' '}
                <strong className="text-slate-900">{totalCourses}</strong> khóa học
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => {
                    setPage((p) => Math.max(1, p - 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="h-8 px-2.5 text-xs gap-1"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Trước
                </Button>
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((p) => p === 1 || p === totalPages || Math.abs(p - page) <= 2)
                  .map((p, idx, arr) => {
                    const prev = arr[idx - 1];
                    return (
                      <React.Fragment key={p}>
                        {prev && p - prev > 1 && (
                          <span className="px-1 text-xs text-slate-400">...</span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setPage(p);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className={`h-8 min-w-8 px-2.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                            p === page
                              ? 'bg-blue-600 text-white shadow-xs'
                              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {p}
                        </button>
                      </React.Fragment>
                    );
                  })}
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => {
                    setPage((p) => Math.min(totalPages, p + 1));
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="h-8 px-2.5 text-xs gap-1"
                >
                  Sau
                  <ChevronRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
