'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutGrid, Sliders, BookOpen, GraduationCap } from 'lucide-react';
import { useAuth } from '@/lib/auth';

export function Sidebar() {
  const pathname = usePathname();
  const { user, isAdmin } = useAuth();
  const isCoursesActive = pathname === '/' || pathname.startsWith('/courses') || pathname.startsWith('/paid-courses');
  const isEnglishActive = (pathname.startsWith('/lay-goc-tieng-anh') || pathname.startsWith('/hoc-tieng-anh'));
  const isMyCoursesActive = pathname.startsWith('/my-courses');

  return (
    <aside className="w-56 bg-white border-r border-slate-200 hidden md:flex flex-col shrink-0 select-none sticky top-16 h-[calc(100vh-64px)] z-30 p-3 justify-between shadow-xs">
      <div className="space-y-4">
        <div>
          <span className="text-[10px] font-mono tracking-wider text-slate-400 px-2.5 uppercase font-semibold block mb-1">
            KHÁM PHÁ KHÓA HỌC
          </span>
          <div className="space-y-1">
            <Link
              href="/hoc-tieng-anh"
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                isEnglishActive
                  ? 'bg-blue-50 text-blue-700 font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <GraduationCap className={`w-4 h-4 ${isEnglishActive ? 'text-blue-600' : 'text-slate-400'}`} />
              <span>Học tiếng Anh</span>
            </Link>

            <Link
              href="/"
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                isCoursesActive
                  ? 'bg-blue-50 text-blue-700 font-semibold shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <LayoutGrid className={`w-4 h-4 ${isCoursesActive ? 'text-blue-600' : 'text-slate-400'}`} />
              <span>Tất cả khóa học</span>
            </Link>

            {user && (
              <Link
                href="/my-courses"
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                  isMyCoursesActive
                    ? 'bg-blue-50 text-blue-700 font-semibold shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <BookOpen className={`w-4 h-4 ${isMyCoursesActive ? 'text-blue-600' : 'text-slate-400'}`} />
                <span>Khóa học của tôi</span>
              </Link>
            )}
          </div>
        </div>

        {isAdmin && (
          <div className="pt-2 border-t border-slate-200">
            <span className="text-[10px] font-mono tracking-wider text-blue-600 px-2.5 uppercase font-bold block mb-1">
              QUẢN TRỊ VIÊN
            </span>
            <Link
              href="/admin"
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                pathname.startsWith('/admin')
                  ? 'bg-blue-50 text-blue-700 font-semibold border border-blue-200'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Sliders className="w-4 h-4 text-blue-600" />
              <span>Quản trị Khóa học</span>
            </Link>
          </div>
        )}
      </div>

      <div className="p-2 border-t border-slate-100 text-[11px] text-slate-400 font-mono">
        CourseFree • Premium LMS
      </div>
    </aside>
  );
}
