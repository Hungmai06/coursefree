'use client';

import React, { useState, useEffect } from 'react';
import {
  HardDrive,
  Download,
  Upload,
  RefreshCw,
  AlertTriangle,
  CloudDownload,
  CheckCircle2,
  Image as ImageIcon,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { useDialog } from '../ui/DialogProvider';

function formatBytesUi(bytes?: number): string {
  const b = Number(bytes || 0);
  if (b <= 0) return '0 B';
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  if (b < 1024 * 1024 * 1024) return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  return `${(b / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function AdminMediaTab() {
  const { showAlert } = useDialog();
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [migrating, setMigrating] = useState(false);
  const [migrateResult, setMigrateResult] = useState<any>(null);
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState('');
  const [exporting, setExporting] = useState(false);

  const loadStats = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/admin/media/stats');
      if (res.ok) setStats(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  const handleExportZip = async () => {
    try {
      setExporting(true);
      const res = await fetch('/api/admin/media/export');
      if (!res.ok) {
        await showAlert({
          title: 'Lỗi xuất backup',
          message: 'Không thể xuất file backup hình ảnh.',
          variant: 'danger',
        });
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `coursefree-uploads-${new Date().toISOString().slice(0, 10)}.zip`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const handleImportZip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportMsg('');
    try {
      const form = new FormData();
      form.append('archive', file);
      const res = await fetch('/api/admin/media/import', {
        method: 'POST',
        body: form,
      });
      const data = await res.json();
      if (res.ok) {
        setImportMsg(data.message || `Đã khôi phục ${data.importedCount} ảnh.`);
        loadStats();
      } else {
        setImportMsg(data.error || 'Khôi phục thất bại');
      }
    } finally {
      setImporting(false);
      e.target.value = '';
    }
  };

  const handleMigrate = async (includeAllExternal: boolean) => {
    setMigrating(true);
    setMigrateResult(null);
    try {
      const res = await fetch('/api/admin/media/migrate-cloudinary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ includeAllExternal }),
      });
      const data = await res.json();
      setMigrateResult(data);
      loadStats();
    } finally {
      setMigrating(false);
    }
  };

  const alertLevel = stats?.alertLevel || 'ok';

  return (
    <div className="space-y-6">
      {/* Cảnh báo ổ cứng >= 80% hoặc >= 90% */}
      {alertLevel === 'critical' && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="text-xs space-y-0.5">
            <p className="font-bold">
              Cảnh báo nghiêm trọng: Dung lượng ổ cứng đã vượt 90% ({stats.diskUsedPercent}%)!
            </p>
            <p>
              Hãy dọn dẹp dữ liệu không dùng hoặc mở rộng ổ cứng VPS ngay để tránh lỗi upload và ghi database.
            </p>
          </div>
        </div>
      )}

      {alertLevel === 'warning' && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div className="text-xs space-y-0.5">
            <p className="font-bold">
              Cảnh báo: Dung lượng ổ cứng đã vượt 80% ({stats.diskUsedPercent}%)!
            </p>
            <p>Hãy kiểm tra dung lượng trống còn lại trên VPS.</p>
          </div>
        </div>
      )}

      {/* Thống kê lưu trữ & Ổ cứng */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shrink-0">
            <ImageIcon className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] text-slate-500 font-medium">Dung lượng ảnh đã dùng</p>
            <p className="text-lg font-bold text-slate-900">
              {loading ? '...' : formatBytesUi(stats?.imagesBytes)}
            </p>
            <p className="text-[10px] text-slate-400">{stats?.imageCount ?? 0} file trên VPS</p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shrink-0">
            <HardDrive className="w-5 h-5" />
          </div>
          <div>
            <p className="text-[11px] text-slate-500 font-medium">Ổ cứng còn lại</p>
            <p className="text-lg font-bold text-slate-900">
              {loading ? '...' : formatBytesUi(stats?.freeDiskBytes)}
            </p>
            <p className="text-[10px] text-slate-400">
              Tổng: {formatBytesUi(stats?.totalDiskBytes)} ({stats?.diskUsedPercent ?? 0}% đã dùng)
            </p>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-[11px] text-slate-500 font-medium">Nguồn ảnh trong DB</p>
            <p className="text-xs text-slate-700 mt-1">
              VPS nội bộ: <strong>{stats?.localCount ?? 0}</strong>
            </p>
            <p className="text-xs text-slate-700">
              Cloudinary: <strong>{stats?.cloudinaryCount ?? 0}</strong> • Ngoài: <strong>{stats?.externalCount ?? 0}</strong>
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={loadStats} title="Làm mới">
            <RefreshCw className="w-4 h-4 text-slate-500" />
          </Button>
        </div>
      </div>

      {/* Export & Import Backup hình ảnh khi chuyển VPS */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Sao Lưu & Di Chuyển Hình Ảnh (Export / Import ZIP)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Đóng gói toàn bộ thư mục ảnh <code className="bg-slate-100 px-1 rounded">/uploads</code> để di chuyển sang VPS khác nhanh chóng.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="primary"
            size="sm"
            onClick={handleExportZip}
            disabled={exporting}
            className="gap-1.5 text-xs font-semibold"
          >
            <Download className="w-3.5 h-3.5" />
            {exporting ? 'Đang đóng gói...' : 'Export toàn bộ ảnh (.zip)'}
          </Button>

          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-blue-600" />
            <span>{importing ? 'Đang khôi phục...' : 'Import ảnh từ (.zip)'}</span>
            <input
              type="file"
              accept=".zip"
              disabled={importing}
              onChange={handleImportZip}
              className="hidden"
            />
          </label>
        </div>

        {importMsg && (
          <p className="text-xs font-medium text-emerald-600 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            {importMsg}
          </p>
        )}
      </div>

      {/* Công cụ chuyển ảnh từ Cloudinary / URL ngoài về VPS */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Chuyển Ảnh Từ Cloudinary Về VPS (Tối Ưu WebP)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Tải ảnh về VPS, chuyển sang WebP tối ưu và xác minh file thành công trước khi cập nhật đường dẫn tương đối vào Database.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={migrating}
            onClick={() => handleMigrate(false)}
            className="gap-1.5 text-xs font-semibold"
          >
            <CloudDownload className="w-4 h-4 text-blue-600" />
            {migrating ? 'Đang chuyển ảnh...' : `Chuyển ảnh Cloudinary về VPS (${stats?.cloudinaryCount ?? 0})`}
          </Button>

          <Button
            variant="outline"
            size="sm"
            disabled={migrating}
            onClick={() => handleMigrate(true)}
            className="gap-1.5 text-xs font-semibold"
          >
            <CloudDownload className="w-4 h-4 text-slate-600" />
            Kéo tất cả ảnh URL ngoài về VPS
          </Button>
        </div>

        {migrateResult && (
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
            <p className="font-semibold text-slate-900">
              Tìm thấy: {migrateResult.totalFound} • Thành công: {migrateResult.migratedCount} • Thất bại: {migrateResult.failedCount}
            </p>
            {Array.isArray(migrateResult.details) &&
              migrateResult.details.map((d: any, i: number) => (
                <div key={i} className="text-[11px] flex justify-between gap-2">
                  <span className="truncate">{d.title}</span>
                  <span className={d.status === 'migrated' ? 'text-emerald-600' : 'text-rose-600'}>
                    {d.status === 'migrated' ? d.url : d.error}
                  </span>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
