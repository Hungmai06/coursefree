'use client';

import React, { useState, useEffect } from 'react';
import { MessageCircleHeart, ArrowUpRight, Sparkles, Send, MessageSquare } from 'lucide-react';

interface CommunityData {
  zaloUrl?: string;
  telegramUrl?: string;
  communityTitle?: string;
}

export function CommunityStatsBar() {
  const [data, setData] = useState<CommunityData | null>(null);

  useEffect(() => {
    fetch('/api/stats')
      .then((res) => (res.ok ? res.json() : null))
      .then((resData) => {
        if (resData) setData(resData);
      })
      .catch(() => {});
  }, []);

  const zaloUrl = data?.zaloUrl?.trim() || '';
  const telegramUrl = data?.telegramUrl?.trim() || '';
  const communityTitle = data?.communityTitle || 'Nhóm Cộng Đồng Share Khóa Học';

  if (!zaloUrl && !telegramUrl) return null;

  return (
    <div className="bg-gradient-to-r from-blue-50 via-indigo-50/70 to-white border border-blue-200/80 rounded-2xl p-4 sm:p-5 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
          <MessageCircleHeart className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap mb-0.5">
            <h3 className="text-xs sm:text-sm font-bold text-slate-900">
              {communityTitle}
            </h3>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-blue-600 text-white">
              <Sparkles className="w-2.5 h-2.5" />
              CẬP NHẬT HÀNG NGÀY
            </span>
          </div>
          <p className="text-[11px] sm:text-xs text-slate-600 leading-snug">
            Tham gia nhóm để nhận khóa học mới và tài liệu chia sẻ miễn phí mỗi ngày.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0 flex-wrap">
        {zaloUrl && (
          <a
            href={zaloUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all hover:scale-[1.02]"
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Zalo</span>
            <ArrowUpRight className="w-3 h-3" />
          </a>
        )}

        {telegramUrl && (
          <a
            href={telegramUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all hover:scale-[1.02]"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Telegram</span>
            <ArrowUpRight className="w-3 h-3" />
          </a>
        )}
      </div>
    </div>
  );
}
