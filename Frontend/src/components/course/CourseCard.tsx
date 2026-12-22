'use client';

import React from 'react';
import Link from 'next/link';
import { Play, BookOpen, Clock, MessageCircle, CheckCircle2 } from 'lucide-react';
import { CourseWithStats } from '@/lib/types';
import { formatVnd, calcDiscountPercent } from '@/lib/utils';
import { Button } from '../ui/Button';

interface CourseCardProps {
  course: CourseWithStats;
  onBuyClick?: (course: CourseWithStats) => void;
}

export function CourseCard({ course, onBuyClick }: CourseCardProps) {
  const isOwned = Boolean(course.isFree || course.isOwned);
  const hasProgress = (course.completedLessons || 0) > 0;
  const discountPercent = !course.isFree ? calcDiscountPercent(course.price, course.originalPrice) : 0;

  const learnUrl = course.firstLessonId
    ? `/watch/${course.id}/${course.firstLessonId}`
    : `/courses/${course.id}`;

  return (
    <div className="bg-white border border-slate-200 hover:border-blue-300 hover:shadow-md rounded-2xl overflow-hidden transition-all duration-200 group flex flex-col h-full">
      {/* Ảnh đại diện tỷ lệ 16:9 */}
      <Link href={`/courses/${course.id}`} className="relative block aspect-video bg-slate-100 overflow-hidden shrink-0">
        <img
          src={
            course.thumbnail ||
            'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=80'
          }
          alt={course.title}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
        />

        {/* Badge danh mục */}
        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-lg text-[10px] font-semibold tracking-wide uppercase bg-white/95 text-slate-800 border border-slate-200/80 shadow-xs backdrop-blur-xs">
          {course.category}
        </span>

        {/* Badge giảm giá hoặc Đã sở hữu */}
        {isOwned && !course.isFree ? (
          <span className="absolute top-3 right-3 px-2.5 py-1 rounded-lg text-[10px] font-semibold bg-emerald-600 text-white shadow-xs flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3" />
            Đã sở hữu
          </span>
        ) : discountPercent > 0 ? (
          <span className="absolute top-3 right-3 px-2 py-1 rounded-lg text-[10px] font-bold bg-rose-600 text-white shadow-xs">
            -{discountPercent}%
          </span>
        ) : null}
      </Link>

      {/* Nội dung card (ấn vào khung để xem chi tiết khóa học) */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between space-y-3">
        <Link href={`/courses/${course.id}`} className="block space-y-2 flex-1">
          <h3 className="font-bold text-sm sm:text-[15px] text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-2 leading-snug min-h-[2.5rem]">
            {course.title}
          </h3>

          <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed min-h-[2.25rem]">
            {course.description || 'Khóa học thực chiến trên nền tảng trực tuyến CourseFree.'}
          </p>

          {/* Metadata: Tổng bài giảng & Thời lượng (nếu có) */}
          <div className="flex items-center gap-3 pt-1 text-[11px] font-mono text-slate-500">
            <span className="flex items-center gap-1">
              <BookOpen className="w-3.5 h-3.5 text-slate-400" />
              {course.totalLessons} bài giảng
            </span>
            {course.duration && course.duration !== '0h 00m' && (
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                {course.duration}
              </span>
            )}
          </div>
        </Link>

        {/* Footer: Giá bán & 1 nút hành động gọn gàng */}
        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <div>
            {course.isFree ? (
              <span className="text-sm font-bold text-emerald-600">Miễn phí</span>
            ) : (
              <div className="flex items-baseline gap-1.5 flex-wrap">
                <span className="text-base font-bold text-slate-900">
                  {formatVnd(course.price)}
                </span>
                {course.originalPrice && course.originalPrice > course.price && (
                  <span className="text-[11px] text-slate-400 line-through">
                    {formatVnd(course.originalPrice)}
                  </span>
                )}
              </div>
            )}
          </div>

          {isOwned ? (
            <Link href={learnUrl} className="shrink-0">
              <Button variant="primary" size="sm" className="h-8 px-3.5 text-xs gap-1.5 font-semibold whitespace-nowrap">
                <Play className="w-3 h-3 fill-current" />
                {hasProgress ? 'Tiếp tục học' : 'Vào học'}
              </Button>
            </Link>
          ) : onBuyClick ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => onBuyClick(course)}
              className="h-8 px-3.5 text-xs gap-1.5 font-semibold bg-blue-600 hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Liên hệ mở khóa
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
