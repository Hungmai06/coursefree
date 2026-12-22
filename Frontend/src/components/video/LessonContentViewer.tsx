'use client';

import React, { useState, useEffect } from 'react';
import {
  FileText,
  FileSpreadsheet,
  Presentation,
  Archive,
  ExternalLink,
  RefreshCw,
  AlertTriangle,
  Download,
  Music,
  Image as ImageIcon,
} from 'lucide-react';
import { Button } from '../ui/Button';

interface LessonContentViewerProps {
  lesson: {
    id: string;
    title: string;
    url?: string | null;
    driveFileId?: string | null;
    fileType?: string | null;
    fileSize?: string | null;
  };
  darkMode?: boolean;
}

function getYouTubeId(url: string): string | null {
  const m = url.match(/^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|&v=)([^#&?]*).*/);
  return m && m[2].length === 11 ? m[2] : null;
}

function getVimeoId(url: string): string | null {
  const m = url.match(/vimeo\.com\/(?:.*\/)?(\d+)(?:$|\/|\?)/);
  return m ? m[1] : null;
}

function getDriveId(url: string, explicitId?: string | null): string | null {
  if (explicitId) return explicitId;
  if (!url || url.includes('/drive/folders/')) return null;
  const m1 = url.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (m1) return m1[1];
  const m2 = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  return m2 ? m2[1] : null;
}

export function LessonContentViewer({ lesson, darkMode = false }: LessonContentViewerProps) {
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const cleanUrl = (lesson.url || '').trim();
  const driveId = getDriveId(cleanUrl, lesson.driveFileId);
  const youtubeId = cleanUrl ? getYouTubeId(cleanUrl) : null;
  const vimeoId = !youtubeId && cleanUrl ? getVimeoId(cleanUrl) : null;
  const fileType = lesson.fileType || 'video';

  useEffect(() => {
    setIsLoading(true);
    setHasError(false);
  }, [lesson.id, reloadKey]);

  const handleRetry = () => {
    setHasError(false);
    setIsLoading(true);
    setReloadKey((k) => k + 1);
  };

  if (!cleanUrl) {
    return (
      <div
        className={`aspect-video w-full rounded-2xl border flex flex-col items-center justify-center p-6 text-center space-y-3 ${
          darkMode ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-slate-900 border-slate-200 text-slate-200'
        }`}
      >
        <AlertTriangle className="w-10 h-10 text-amber-400" />
        <p className="text-sm font-semibold">Bài học này chưa có nguồn nội dung</p>
        <p className="text-xs text-slate-400">
          Nếu đây là sự cố, bạn có thể bấm nút &quot;Báo lỗi&quot; bên dưới để Admin kiểm tra.
        </p>
      </div>
    );
  }

  // 1. ARCHIVE (ZIP / RAR) -> Giao diện tải xuống, không ép vào video player
  if (fileType === 'archive') {
    const downloadUrl = driveId
      ? `https://drive.google.com/uc?export=download&id=${driveId}`
      : cleanUrl;
    return (
      <div
        className={`w-full rounded-2xl border p-8 sm:p-12 flex flex-col items-center justify-center text-center space-y-4 ${
          darkMode ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="w-16 h-16 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
          <Archive className="w-8 h-8" />
        </div>
        <div className="space-y-1 max-w-md">
          <span className="text-[11px] font-mono uppercase text-amber-600 font-bold">
            Tệp nén tài liệu
          </span>
          <h3 className="text-base font-bold">{lesson.title}</h3>
          {lesson.fileSize && (
            <p className="text-xs text-slate-500">Dung lượng: {lesson.fileSize}</p>
          )}
        </div>
        <a href={downloadUrl} target="_blank" rel="noopener noreferrer">
          <Button variant="primary" size="md" className="gap-2 font-semibold">
            <Download className="w-4 h-4" />
            Tải xuống tệp nén
          </Button>
        </a>
      </div>
    );
  }

  // 2. IMAGE (JPG / PNG)
  if (fileType === 'image') {
    const imgSrc = driveId ? `https://drive.google.com/uc?export=view&id=${driveId}` : cleanUrl;
    return (
      <div
        className={`w-full rounded-2xl border overflow-hidden flex flex-col items-center justify-center p-4 ${
          darkMode ? 'bg-slate-900 border-slate-800' : 'bg-slate-950 border-slate-200'
        }`}
      >
        <img
          key={reloadKey}
          src={imgSrc}
          alt={lesson.title}
          onLoad={() => setIsLoading(false)}
          onError={() => {
            setIsLoading(false);
            setHasError(true);
          }}
          className="max-h-[70vh] w-auto object-contain rounded-lg"
        />
        <div className="mt-3 flex items-center gap-2">
          <a href={cleanUrl} target="_blank" rel="noopener noreferrer">
            <Button variant="secondary" size="sm" className="gap-1.5 text-xs">
              <ImageIcon className="w-3.5 h-3.5" />
              Mở ảnh kích thước gốc
            </Button>
          </a>
        </div>
      </div>
    );
  }

  // 3. AUDIO (MP3 / WAV)
  if (fileType === 'audio' && !driveId) {
    return (
      <div
        className={`w-full rounded-2xl border p-8 sm:p-12 flex flex-col items-center justify-center space-y-5 ${
          darkMode ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
          <Music className="w-8 h-8" />
        </div>
        <h3 className="text-base font-bold text-center">{lesson.title}</h3>
        <audio key={reloadKey} controls className="w-full max-w-lg" src={cleanUrl} />
      </div>
    );
  }

  // 4. DIRECT HTML5 VIDEO (.mp4 / .webm / .m4v)
  const isDirectMp4 =
    !driveId && !youtubeId && !vimeoId && /\.(mp4|webm|ogg|mov|m4v)(\?|$)/i.test(cleanUrl);

  if (isDirectMp4) {
    return (
      <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-black border border-slate-800 shadow-lg">
        <video
          key={reloadKey}
          src={cleanUrl}
          controls
          playsInline
          onLoadedData={() => setIsLoading(false)}
          onError={() => {
            setIsLoading(false);
            setHasError(true);
          }}
          className="w-full h-full object-contain"
        />
        {hasError && (
          <div className="absolute inset-0 bg-slate-950/95 flex flex-col items-center justify-center p-6 text-center space-y-3 text-white">
            <AlertTriangle className="w-9 h-9 text-amber-400" />
            <p className="text-sm font-semibold">Không thể phát video này</p>
            <Button variant="primary" size="sm" onClick={handleRetry} className="gap-1.5">
              <RefreshCw className="w-3.5 h-3.5" />
              Thử tải lại
            </Button>
          </div>
        )}
      </div>
    );
  }

  // 5. DOCUMENTS (PDF / DOCX / XLSX / PPTX) hoặc GOOGLE DRIVE VIDEO / YOUTUBE / VIMEO
  let iframeSrc = '';
  if (youtubeId) {
    iframeSrc = `https://www.youtube.com/embed/${youtubeId}?rel=0`;
  } else if (vimeoId) {
    iframeSrc = `https://player.vimeo.com/video/${vimeoId}`;
  } else if (driveId) {
    iframeSrc = `https://drive.google.com/file/d/${driveId}/preview`;
  }

  const isDocType = ['pdf', 'docx', 'xlsx', 'pptx'].includes(fileType);

  if (iframeSrc) {
    const downloadUrl = driveId
      ? `https://drive.google.com/uc?export=download&id=${driveId}`
      : cleanUrl;

    return (
      <div className="space-y-2.5">
        <div
          className={`relative w-full rounded-2xl overflow-hidden border shadow-sm bg-black ${
            isDocType ? 'h-[72vh] min-h-[460px]' : 'aspect-video'
          } ${darkMode ? 'border-slate-800' : 'border-slate-200'}`}
        >
          {/* Loading Skeleton */}
          {isLoading && (
            <div className="absolute inset-0 z-10 bg-slate-900 flex flex-col items-center justify-center gap-3 text-slate-300">
              <div className="w-10 h-10 rounded-full border-2 border-blue-500 border-t-transparent animate-spin" />
              <span className="text-xs font-medium">
                {isDocType ? 'Đang tải tài liệu...' : 'Đang tải trình phát Google Drive...'}
              </span>
            </div>
          )}

          {hasError ? (
            <div className="absolute inset-0 z-20 bg-slate-950 flex flex-col items-center justify-center p-6 text-center space-y-3 text-white">
              <AlertTriangle className="w-10 h-10 text-amber-400" />
              <p className="text-sm font-bold">Không thể tải nội dung</p>
              <p className="text-xs text-slate-400 max-w-sm">
                Tệp có thể đang bị giới hạn quyền chia sẻ trên Google Drive hoặc kết nối mạng bị gián đoạn.
              </p>
              <div className="flex items-center gap-2">
                <Button variant="primary" size="sm" onClick={handleRetry} className="gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5" />
                  Thử tải lại
                </Button>
                <a href={cleanUrl} target="_blank" rel="noopener noreferrer">
                  <Button variant="secondary" size="sm" className="gap-1.5">
                    <ExternalLink className="w-3.5 h-3.5" />
                    Mở trên Drive
                  </Button>
                </a>
              </div>
            </div>
          ) : (
            <iframe
              key={reloadKey}
              src={iframeSrc}
              title={lesson.title}
              allow="autoplay; fullscreen; picture-in-picture"
              allowFullScreen
              onLoad={() => setIsLoading(false)}
              onError={() => {
                setIsLoading(false);
                setHasError(true);
              }}
              className="w-full h-full border-0"
            />
          )}
        </div>

        {/* Thanh thao tác phụ cho tài liệu hoặc khi video cần tải lại */}
        <div className="flex items-center justify-between text-xs px-1">
          <button
            type="button"
            onClick={handleRetry}
            className="text-slate-500 hover:text-blue-600 inline-flex items-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Tải lại trình phát
          </button>

          {isDocType && (
            <a
              href={downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-600 hover:underline font-medium inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              Tải tài liệu xuống
            </a>
          )}
        </div>
      </div>
    );
  }

  // Fallback Link ngoài
  const DocIcon =
    fileType === 'xlsx'
      ? FileSpreadsheet
      : fileType === 'pptx'
      ? Presentation
      : FileText;

  return (
    <div
      className={`w-full rounded-2xl border p-8 sm:p-12 flex flex-col items-center justify-center text-center space-y-4 ${
        darkMode ? 'bg-slate-900 border-slate-800 text-slate-100' : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600">
        <DocIcon className="w-7 h-7" />
      </div>
      <h3 className="text-base font-bold">{lesson.title}</h3>
      <a href={cleanUrl} target="_blank" rel="noopener noreferrer">
        <Button variant="primary" size="md" className="gap-2 font-semibold">
          <ExternalLink className="w-4 h-4" />
          Mở tài nguyên bài học
        </Button>
      </a>
    </div>
  );
}
