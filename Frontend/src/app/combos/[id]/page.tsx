'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ChevronRight,
  Package,
  BookOpen,
  CheckCircle2,
  MessageCircle,
  ExternalLink,
  MonitorSmartphone,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/lib/auth';
import { formatVnd, calcDiscountPercent, openAdminContactMessage } from '@/lib/utils';

export default function ComboDetailPage() {
  const params = useParams();
  const comboId = params.id as string;
  const { user } = useAuth();

  const [combo, setCombo] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [contactPageUrl, setContactPageUrl] = useState('');

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const [res, cfgRes] = await Promise.all([
          fetch(`/api/combos/${comboId}`),
          fetch('/api/config/community'),
        ]);
        if (res.ok) setCombo(await res.json());
        if (cfgRes.ok) {
          const cfg = await cfgRes.json();
          setContactPageUrl(cfg.contactPageUrl || cfg.zaloUrl || cfg.telegramUrl || '');
        }
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [comboId, user?.id]);

  if (loading) {
    return (
      <div className="p-8 max-w-6xl mx-auto">
        <div className="h-48 bg-slate-100 rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (!combo) {
    return (
      <div className="p-8 max-w-xl mx-auto my-12 bg-white border border-slate-200 rounded-2xl text-center space-y-3 shadow-xs">
        <AlertCircle className="w-10 h-10 text-rose-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">Không tìm thấy gói Combo</h2>
        <p className="text-xs text-slate-500">Combo này không tồn tại hoặc đã bị xóa.</p>
        <Link href="/">
          <Button variant="primary" size="sm">Quay về trang chủ</Button>
        </Link>
      </div>
    );
  }

  const discount = calcDiscountPercent(combo.price, combo.originalPrice);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-150">
      {/* Breadcrumb */}
      <nav className="flex items-center gap-1.5 text-xs text-slate-500 flex-wrap">
        <Link href="/" className="hover:text-blue-600 transition-colors">
          Trang chủ
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span>Combo khóa học</span>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-slate-900 font-medium truncate max-w-md">{combo.title}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Content */}
        <div className="lg:col-span-8 space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3 shadow-xs">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono font-bold bg-blue-50 text-blue-700 border border-blue-200">
              <Package className="w-3.5 h-3.5" />
              COMBO {combo.courses?.length || 0} KHÓA HỌC
            </span>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{combo.title}</h1>
            {combo.description && (
              <p className="text-sm text-slate-600 leading-relaxed">{combo.description}</p>
            )}
          </div>

          {/* Danh sách khóa học trong Combo (bấm vào từng khóa để xem chi tiết khóa đó) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-blue-600" />
                Nội dung Combo ({combo.courses?.length || 0} khóa học)
              </h2>
              <span className="text-xs text-slate-500">
                Bấm vào từng khóa để xem chi tiết &amp; học thử
              </span>
            </div>

            <div className="space-y-3">
              {(combo.courses || []).map((c: any, idx: number) => (
                <Link
                  key={c.id}
                  href={`/courses/${c.id}`}
                  className="flex flex-col sm:flex-row gap-4 p-3.5 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/30 transition-all group"
                >
                  <div className="w-full sm:w-44 aspect-video rounded-lg overflow-hidden bg-slate-100 shrink-0">
                    <img
                      src={
                        c.thumbnail ||
                        'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=800&q=80'
                      }
                      alt={c.title}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                          Khóa {idx + 1} • {c.category}
                        </span>
                        {c.isOwned && (
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Đã sở hữu
                          </span>
                        )}
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 group-hover:text-blue-600 transition-colors mt-1">
                        {c.title}
                      </h3>
                      {c.description && (
                        <p className="text-xs text-slate-500 line-clamp-2 mt-1">{c.description}</p>
                      )}
                    </div>
                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="text-slate-500 font-mono">
                        {c.lessonsCount || 0} bài giảng
                      </span>
                      <span className="inline-flex items-center gap-1 text-blue-600 font-semibold group-hover:underline">
                        Xem chi tiết khóa học <ExternalLink className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Sticky Purchase Sidebar */}
        <aside className="lg:col-span-4 lg:sticky lg:top-20">
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm">
            <div className="aspect-video bg-slate-100 relative">
              <img
                src={
                  combo.thumbnail ||
                  'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=80'
                }
                alt={combo.title}
                className="w-full h-full object-cover"
              />
              {discount > 0 && (
                <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-bold shadow-xs">
                  -{discount}%
                </span>
              )}
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-baseline gap-2.5">
                <span className="text-2xl font-bold text-blue-600">
                  {formatVnd(combo.price)}
                </span>
                {combo.originalPrice && combo.originalPrice > combo.price && (
                  <span className="text-sm text-slate-400 line-through">
                    {formatVnd(combo.originalPrice)}
                  </span>
                )}
              </div>

              {combo.isOwned ? (
                <Link href="/my-courses" className="block">
                  <Button variant="primary" className="w-full gap-2 font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
                    Đã sở hữu • Vào khóa học của tôi
                  </Button>
                </Link>
              ) : (
                <Button
                  variant="primary"
                  onClick={() =>
                    openAdminContactMessage(
                      contactPageUrl,
                      `Combo: ${combo.title}`,
                      formatVnd(combo.price),
                      user?.email
                    )
                  }
                  className="w-full gap-2 font-semibold"
                >
                  <MessageCircle className="w-4 h-4" />
                  Liên hệ Admin mở khóa Combo
                </Button>
              )}

              <div className="pt-3 border-t border-slate-100 space-y-2 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Mở khóa trọn bộ {combo.courses?.length || 0} khóa học</span>
                </div>
                <div className="flex items-center gap-2">
                  <MonitorSmartphone className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Học trực tiếp trên máy tính, tablet và điện thoại</span>
                </div>
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Lưu tiến độ học tập &amp; tài liệu đi kèm</span>
                </div>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
