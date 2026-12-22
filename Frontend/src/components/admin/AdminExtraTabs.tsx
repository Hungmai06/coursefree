'use client';

import React, { useState, useEffect } from 'react';
import {
  CheckCircle2,
  XCircle,
  UserPlus,
  Trash2,
  Package,
  Flag,
  RefreshCw,
  Plus,
  Users,
  BookOpen,
  UserCheck,
  Search,
  KeyRound,
  Wallet,
  Download,
  TrendingUp,
  ChevronDown,
  X,
  Upload,
  ExternalLink,
  Edit,
} from 'lucide-react';
import { Button } from '../ui/Button';
import { useDialog } from '../ui/DialogProvider';
import { formatVnd } from '@/lib/utils';

export function AdminCombosTab({ courses }: { courses: any[] }) {
  const { showConfirm, showAlert } = useDialog();
  const [combos, setCombos] = useState<any[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [thumbnail, setThumbnail] = useState('');
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [price, setPrice] = useState('59000');
  const [originalPrice, setOriginalPrice] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [filterCategory, setFilterCategory] = useState('Tất cả');
  const [courseQuery, setCourseQuery] = useState('');
  const [saving, setSaving] = useState(false);

  // Edit combo state
  const [editingCombo, setEditingCombo] = useState<{
    id: string;
    title: string;
    description: string;
    thumbnail: string;
    price: string;
    originalPrice: string;
    courseIds: string[];
  } | null>(null);
  const [editFilterCat, setEditFilterCat] = useState('Tất cả');
  const [editQuery, setEditQuery] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [uploadingEditThumb, setUploadingEditThumb] = useState(false);

  const paidCourses = courses.filter((c) => !c.isFree);
  const comboCategories = Array.from(
    new Set(paidCourses.map((c) => c.category).filter(Boolean))
  );
  const filteredPaidCourses = paidCourses.filter((c) => {
    const matchCat = filterCategory === 'Tất cả' || c.category === filterCategory;
    const q = courseQuery.trim().toLowerCase();
    const matchQ =
      !q ||
      (c.title || '').toLowerCase().includes(q) ||
      (c.category || '').toLowerCase().includes(q);
    return matchCat && matchQ;
  });

  const handleUploadComboThumb = async (file: File | undefined) => {
    if (!file) return;
    setUploadingThumb(true);
    try {
      const form = new FormData();
      form.append('image', file);
      const res = await fetch('/api/admin/upload-image', { method: 'POST', body: form });
      const data = await res.json();
      if (res.ok && data.url) {
        setThumbnail(data.url);
      } else {
        await showAlert({
          title: 'Upload ảnh thất bại',
          message: data?.error || 'Không thể tải ảnh combo lên.',
          variant: 'danger',
        });
      }
    } catch {
      await showAlert({
        title: 'Upload ảnh thất bại',
        message: 'Không thể kết nối máy chủ để tải ảnh.',
        variant: 'danger',
      });
    } finally {
      setUploadingThumb(false);
    }
  };

  const loadCombos = async () => {
    const res = await fetch('/api/combos');
    if (res.ok) setCombos(await res.json());
  };

  useEffect(() => {
    loadCombos();
  }, []);

  const toggleCourse = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || selectedIds.length === 0) return;
    setSaving(true);
    try {
      const res = await fetch('/api/combos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          description,
          thumbnail: thumbnail.trim() || undefined,
          price: Number(price) || 0,
          originalPrice: originalPrice ? Number(originalPrice) : null,
          courseIds: selectedIds,
        }),
      });
      if (res.ok) {
        setTitle('');
        setDescription('');
        setThumbnail('');
        setSelectedIds([]);
        loadCombos();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const ok = await showConfirm({
      title: 'Xóa gói Combo',
      message: 'Bạn có chắc chắn muốn xóa gói combo này không?',
      confirmText: 'Xóa combo',
      variant: 'danger',
    });
    if (!ok) return;
    const res = await fetch(`/api/combos/${id}`, { method: 'DELETE' });
    if (res.ok) loadCombos();
  };

  const handleSaveEditCombo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCombo || !editingCombo.title.trim() || editingCombo.courseIds.length === 0) return;
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/combos/${editingCombo.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editingCombo.title.trim(),
          description: editingCombo.description,
          thumbnail: editingCombo.thumbnail.trim() || undefined,
          price: Number(editingCombo.price) || 0,
          originalPrice: editingCombo.originalPrice ? Number(editingCombo.originalPrice) : null,
          courseIds: editingCombo.courseIds,
        }),
      });
      if (res.ok) {
        setEditingCombo(null);
        loadCombos();
      } else {
        const data = await res.json().catch(() => ({}));
        await showAlert({
          title: 'Cập nhật thất bại',
          message: data?.error || 'Không thể cập nhật combo.',
          variant: 'danger',
        });
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleUploadEditComboThumb = async (file: File | undefined) => {
    if (!file || !editingCombo) return;
    setUploadingEditThumb(true);
    try {
      const form = new FormData();
      form.append('image', file);
      const res = await fetch('/api/admin/upload-image', { method: 'POST', body: form });
      const data = await res.json();
      if (res.ok && data.url) {
        setEditingCombo((prev) => (prev ? { ...prev, thumbnail: data.url } : prev));
      } else {
        await showAlert({
          title: 'Upload ảnh thất bại',
          message: data?.error || 'Không thể tải ảnh combo lên.',
          variant: 'danger',
        });
      }
    } finally {
      setUploadingEditThumb(false);
    }
  };

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleCreate}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-xs"
      >
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Package className="w-4 h-4 text-blue-600" /> Tạo Combo Khóa Học Mới
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Tên combo (vd: Combo Kế toán thực hành)"
            className="h-9 bg-slate-50 border border-slate-200 rounded-lg px-3 text-xs"
          />
          <input
            type="number"
            required
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="Giá combo (VND)"
            className="h-9 bg-slate-50 border border-slate-200 rounded-lg px-3 text-xs"
          />
          <input
            type="number"
            value={originalPrice}
            onChange={(e) => setOriginalPrice(e.target.value)}
            placeholder="Giá gốc (nếu có)"
            className="h-9 bg-slate-50 border border-slate-200 rounded-lg px-3 text-xs"
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Mô tả ngắn gói combo..."
            className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg px-3 text-xs"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={thumbnail}
              onChange={(e) => setThumbnail(e.target.value)}
              placeholder="Ảnh đại diện combo 16:9 (Upload hoặc dán link)..."
              className="flex-1 h-9 bg-slate-50 border border-slate-200 rounded-lg px-3 text-xs"
            />
            <label className="inline-flex items-center gap-1 px-3 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
              <Upload className="w-3.5 h-3.5 text-blue-600" />
              <span>{uploadingThumb ? 'Đang nén...' : 'Upload'}</span>
              <input
                type="file"
                accept="image/*"
                disabled={uploadingThumb}
                onChange={(e) => {
                  handleUploadComboThumb(e.target.files?.[0]);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>
          </div>
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-700">
              Chọn các khóa học có phí trong combo ({selectedIds.length} đã chọn):
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="h-8 bg-slate-50 border border-slate-200 rounded-lg px-2.5 text-xs"
              >
                <option value="Tất cả">Tất cả danh mục ({paidCourses.length})</option>
                {comboCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={courseQuery}
                  onChange={(e) => setCourseQuery(e.target.value)}
                  placeholder="Tìm khóa học..."
                  className="h-8 bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-2.5 text-xs w-44"
                />
              </div>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-52 overflow-y-auto p-2.5 border border-slate-200 rounded-lg bg-slate-50">
            {filteredPaidCourses.length === 0 ? (
              <p className="text-xs text-slate-400 col-span-full py-2 text-center">
                Không có khóa học nào phù hợp bộ lọc.
              </p>
            ) : (
              filteredPaidCourses.map((c) => (
                <label
                  key={c.id}
                  className={`flex items-center gap-2 text-xs p-1.5 rounded-md cursor-pointer transition-colors ${
                    selectedIds.includes(c.id)
                      ? 'bg-blue-50 text-blue-800 font-medium'
                      : 'text-slate-700 hover:bg-white'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(c.id)}
                    onChange={() => toggleCourse(c.id)}
                  />
                  <span className="truncate flex-1">{c.title}</span>
                  <span className="text-[10px] text-slate-400 shrink-0">{c.category}</span>
                </label>
              ))
            )}
          </div>
        </div>
        <Button type="submit" variant="primary" size="sm" disabled={saving} className="gap-1.5">
          <Plus className="w-3.5 h-3.5" /> {saving ? 'Đang tạo...' : 'Tạo Combo'}
        </Button>
      </form>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-mono text-[10px]">
            <tr>
              <th className="py-3 px-4">Tên Combo</th>
              <th className="py-3 px-4">Số khóa</th>
              <th className="py-3 px-4">Giá bán</th>
              <th className="py-3 px-4 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {combos.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-8 text-center text-slate-400">
                  Chưa có gói combo nào.
                </td>
              </tr>
            ) : (
              combos.map((cb) => (
                <tr key={cb.id}>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      {cb.thumbnail && (
                        <img
                          src={cb.thumbnail}
                          alt={cb.title}
                          className="w-12 h-7 object-cover rounded border border-slate-200 shrink-0"
                        />
                      )}
                      <div>
                        <p className="font-semibold text-slate-900">{cb.title}</p>
                        <a
                          href={`/combos/${cb.id}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline"
                        >
                          Xem trang Combo <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-4 font-mono">{cb.courses?.length || 0} khóa</td>
                  <td className="py-3 px-4 font-semibold text-blue-600">{formatVnd(cb.price)}</td>
                  <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditFilterCat('Tất cả');
                        setEditQuery('');
                        setEditingCombo({
                          id: cb.id,
                          title: cb.title || '',
                          description: cb.description || '',
                          thumbnail: cb.thumbnail || '',
                          price: String(cb.price ?? 0),
                          originalPrice: cb.originalPrice ? String(cb.originalPrice) : '',
                          courseIds: (cb.courses || []).map((c: any) => c.id),
                        });
                      }}
                      className="h-7 text-xs gap-1"
                    >
                      <Edit className="w-3 h-3 text-blue-600" />
                      Sửa
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => handleDelete(cb.id)} className="text-rose-600">
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Modal Chỉnh Sửa Combo */}
      {editingCombo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 relative space-y-4">
            <button
              type="button"
              onClick={() => setEditingCombo(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Package className="w-4 h-4 text-blue-600" /> Chỉnh Sửa Combo Khóa Học
            </h3>
            <form onSubmit={handleSaveEditCombo} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  value={editingCombo.title}
                  onChange={(e) => setEditingCombo({ ...editingCombo, title: e.target.value })}
                  placeholder="Tên combo"
                  className="h-9 bg-slate-50 border border-slate-200 rounded-lg px-3"
                />
                <input
                  type="number"
                  required
                  min={0}
                  value={editingCombo.price}
                  onChange={(e) => setEditingCombo({ ...editingCombo, price: e.target.value })}
                  placeholder="Giá bán (VNĐ)"
                  className="h-9 bg-slate-50 border border-slate-200 rounded-lg px-3"
                />
                <input
                  type="number"
                  min={0}
                  value={editingCombo.originalPrice}
                  onChange={(e) =>
                    setEditingCombo({ ...editingCombo, originalPrice: e.target.value })
                  }
                  placeholder="Giá gốc (nếu có)"
                  className="h-9 bg-slate-50 border border-slate-200 rounded-lg px-3"
                />
              </div>

              <input
                type="text"
                value={editingCombo.description}
                onChange={(e) => setEditingCombo({ ...editingCombo, description: e.target.value })}
                placeholder="Mô tả ngắn gói combo..."
                className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg px-3"
              />

              <div className="flex gap-2">
                <input
                  type="text"
                  value={editingCombo.thumbnail}
                  onChange={(e) => setEditingCombo({ ...editingCombo, thumbnail: e.target.value })}
                  placeholder="Ảnh đại diện combo 16:9..."
                  className="flex-1 h-9 bg-slate-50 border border-slate-200 rounded-lg px-3"
                />
                <label className="inline-flex items-center gap-1 px-3 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5 text-blue-600" />
                  <span>{uploadingEditThumb ? 'Đang nén...' : 'Upload'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingEditThumb}
                    onChange={(e) => {
                      handleUploadEditComboThumb(e.target.files?.[0]);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-semibold text-slate-700">
                    Khóa học trong combo ({editingCombo.courseIds.length} đã chọn):
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={editFilterCat}
                      onChange={(e) => setEditFilterCat(e.target.value)}
                      className="h-8 bg-slate-50 border border-slate-200 rounded-lg px-2.5 text-xs"
                    >
                      <option value="Tất cả">Tất cả danh mục ({paidCourses.length})</option>
                      {comboCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={editQuery}
                      onChange={(e) => setEditQuery(e.target.value)}
                      placeholder="Tìm khóa học..."
                      className="h-8 bg-slate-50 border border-slate-200 rounded-lg px-2.5 text-xs w-40"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto p-2.5 border border-slate-200 rounded-lg bg-slate-50">
                  {paidCourses
                    .filter((c) => {
                      const matchCat = editFilterCat === 'Tất cả' || c.category === editFilterCat;
                      const q = editQuery.trim().toLowerCase();
                      const matchQ =
                        !q ||
                        (c.title || '').toLowerCase().includes(q) ||
                        (c.category || '').toLowerCase().includes(q);
                      return matchCat && matchQ;
                    })
                    .map((c) => {
                      const checked = editingCombo.courseIds.includes(c.id);
                      return (
                        <label
                          key={c.id}
                          className={`flex items-center gap-2 p-1.5 rounded-md cursor-pointer ${
                            checked ? 'bg-blue-50 text-blue-800 font-medium' : 'text-slate-700 hover:bg-white'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setEditingCombo((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      courseIds: prev.courseIds.includes(c.id)
                                        ? prev.courseIds.filter((x) => x !== c.id)
                                        : [...prev.courseIds, c.id],
                                    }
                                  : prev
                              )
                            }
                          />
                          <span className="truncate flex-1">{c.title}</span>
                          <span className="text-[10px] text-slate-400 shrink-0">{c.category}</span>
                        </label>
                      );
                    })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setEditingCombo(null)}>
                  Hủy
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={savingEdit}>
                  {savingEdit ? 'Đang lưu...' : 'Lưu thay đổi'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function AdminOrdersTab({
  courses,
  prefillEmail,
}: {
  courses: any[];
  prefillEmail?: string;
}) {
  const { showConfirm } = useDialog();
  const paidCourses = courses.filter((c) => !c.isFree);
  const [orders, setOrders] = useState<any[]>([]);
  const [enrollments, setEnrollments] = useState<any[]>([]);
  const [grantEmail, setGrantEmail] = useState(prefillEmail || '');

  useEffect(() => {
    if (prefillEmail) setGrantEmail(prefillEmail);
  }, [prefillEmail]);
  const [grantCourseId, setGrantCourseId] = useState(paidCourses[0]?.id || '');
  const [courseSearch, setCourseSearch] = useState('');
  const [courseDropdownOpen, setCourseDropdownOpen] = useState(false);
  const [granting, setGranting] = useState(false);
  const [grantFeedback, setGrantFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const selectedCourse = paidCourses.find((c) => c.id === grantCourseId);
  const filteredPaidCourses = paidCourses.filter((c) => {
    const q = courseSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      (c.title || '').toLowerCase().includes(q) ||
      (c.category || '').toLowerCase().includes(q)
    );
  });

  const loadAll = async () => {
    const [oRes, eRes] = await Promise.all([
      fetch('/api/admin/orders'),
      fetch('/api/admin/enrollments'),
    ]);
    if (oRes.ok) setOrders(await oRes.json());
    if (eRes.ok) setEnrollments(await eRes.json());
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!grantCourseId && paidCourses.length > 0) setGrantCourseId(paidCourses[0].id);
  }, [courses]);

  const handleConfirmOrder = async (orderId: string, action: 'approve' | 'cancel') => {
    const res = await fetch(`/api/orders/${orderId}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    if (res.ok) loadAll();
  };

  const handleDeleteOrder = async (orderId: string, orderCode: string) => {
    const ok = await showConfirm({
      title: 'Xóa hóa đơn (bill)',
      message: `Bạn có chắc muốn xóa hóa đơn ${orderCode} khỏi lịch sử giao dịch?`,
      confirmText: 'Xóa bill',
      variant: 'danger',
    });
    if (!ok) return;
    const res = await fetch(`/api/admin/orders/${orderId}`, { method: 'DELETE' });
    if (res.ok) loadAll();
  };

  const handleManualGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantEmail.trim() || !grantCourseId) return;
    setGranting(true);
    setGrantFeedback(null);
    try {
      const res = await fetch('/api/admin/enrollments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: grantEmail.trim(), courseId: grantCourseId }),
      });
      const data = await res.json();
      if (res.ok) {
        setGrantFeedback({
          ok: true,
          msg: data.driveNote || `Đã cấp quyền thành công cho ${grantEmail.trim()}!`,
        });
        setGrantEmail('');
        loadAll();
      } else {
        setGrantFeedback({ ok: false, msg: data.error || 'Không thể cấp quyền' });
      }
    } catch {
      setGrantFeedback({ ok: false, msg: 'Lỗi kết nối máy chủ' });
    } finally {
      setGranting(false);
    }
  };

  const handleRevoke = async (id: string) => {
    const ok = await showConfirm({
      title: 'Thu hồi quyền học',
      message: 'Thu hồi quyền truy cập khóa học (và Google Drive nếu có) của học viên này?',
      confirmText: 'Thu hồi quyền',
      variant: 'danger',
    });
    if (!ok) return;
    const res = await fetch(`/api/admin/enrollments/${id}`, { method: 'DELETE' });
    if (res.ok) loadAll();
  };

  return (
    <div className="space-y-6">
      {/* Cấp quyền thủ công (chỉ áp dụng cho khóa học Có phí) */}
      <form
        onSubmit={handleManualGrant}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 shadow-xs"
      >
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-blue-600" /> Cấp Quyền Khóa Học Có Phí Theo Email
        </h3>
        {paidCourses.length === 0 ? (
          <p className="text-xs text-slate-500">
            Chưa có khóa học có phí nào. Các khóa học Free không cần cấp quyền thủ công.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="email"
              required
              value={grantEmail}
              onChange={(e) => setGrantEmail(e.target.value)}
              placeholder="Email Google của học viên..."
              className="h-9 bg-slate-50 border border-slate-200 rounded-lg px-3 text-xs"
            />
            <div className="relative">
              <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
                <input
                  type="text"
                  value={
                    courseDropdownOpen
                      ? courseSearch
                      : selectedCourse
                      ? `${selectedCourse.title} (${formatVnd(selectedCourse.price)})`
                      : courseSearch
                  }
                  onFocus={() => {
                    setCourseDropdownOpen(true);
                    setCourseSearch('');
                  }}
                  onChange={(e) => {
                    setCourseSearch(e.target.value);
                    setCourseDropdownOpen(true);
                  }}
                  placeholder="Tìm tên khóa học hoặc bấm để chọn..."
                  className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-14 text-xs outline-none focus:bg-white focus:border-blue-500"
                />
                <div className="absolute right-2 flex items-center gap-1">
                  {(courseSearch || selectedCourse) && (
                    <button
                      type="button"
                      onClick={() => {
                        setCourseSearch('');
                        setCourseDropdownOpen(true);
                      }}
                      className="p-0.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                      title="Tìm lại"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setCourseDropdownOpen((v) => !v)}
                    className="p-0.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                    title="Mở danh sách khóa học"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {courseDropdownOpen && (
                <>
                  <div
                    className="fixed inset-0 z-10"
                    onClick={() => setCourseDropdownOpen(false)}
                  />
                  <div className="absolute left-0 right-0 mt-1 max-h-60 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg z-20 divide-y divide-slate-100">
                    {filteredPaidCourses.length === 0 ? (
                      <div className="p-3 text-xs text-slate-400 text-center">
                        Không tìm thấy khóa học phù hợp.
                      </div>
                    ) : (
                      filteredPaidCourses.map((c) => {
                        const isSelected = c.id === grantCourseId;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setGrantCourseId(c.id);
                              setCourseSearch('');
                              setCourseDropdownOpen(false);
                            }}
                            className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 hover:bg-blue-50 transition-colors cursor-pointer ${
                              isSelected ? 'bg-blue-50/70 text-blue-700 font-semibold' : 'text-slate-700'
                            }`}
                          >
                            <span className="truncate">{c.title}</span>
                            <span className="shrink-0 font-mono text-[11px] text-slate-500">
                              {formatVnd(c.price)}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </>
              )}
            </div>
            <Button type="submit" variant="primary" size="sm" disabled={granting} className="h-9 font-semibold">
              {granting ? 'Đang cấp...' : 'Cấp quyền học ngay'}
            </Button>
          </div>
        )}
        {grantFeedback && (
          <p
            className={`text-xs font-medium ${
              grantFeedback.ok ? 'text-emerald-600' : 'text-rose-600'
            }`}
          >
            {grantFeedback.msg}
          </p>
        )}
      </form>

      {/* Danh sách đơn hàng */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase font-mono text-slate-700">Lịch sử giao dịch</h3>
          <Button variant="ghost" size="sm" onClick={loadAll} className="gap-1 text-xs">
            <RefreshCw className="w-3 h-3" /> Làm mới
          </Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-mono text-[10px]">
              <tr>
                <th className="py-2.5 px-4">Mã đơn</th>
                <th className="py-2.5 px-4">Học viên</th>
                <th className="py-2.5 px-4">Sản phẩm</th>
                <th className="py-2.5 px-4">Số tiền</th>
                <th className="py-2.5 px-4">Trạng thái</th>
                <th className="py-2.5 px-4 text-right">Xác nhận</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((o) => (
                <tr key={o.id}>
                  <td className="py-2.5 px-4 font-mono font-bold">{o.orderCode}</td>
                  <td className="py-2.5 px-4 text-slate-600">{o.user?.email}</td>
                  <td className="py-2.5 px-4 font-medium">{o.course?.title || o.combo?.title}</td>
                  <td className="py-2.5 px-4 font-semibold">{formatVnd(o.amount)}</td>
                  <td className="py-2.5 px-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        o.status === 'paid'
                          ? 'bg-emerald-50 text-emerald-700'
                          : o.status === 'pending'
                          ? 'bg-amber-50 text-amber-700'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {o.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-right space-x-1 whitespace-nowrap">
                    {o.status === 'pending' && (
                      <>
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleConfirmOrder(o.id, 'approve')}
                          className="h-7 px-2 text-[11px] gap-1"
                        >
                          <CheckCircle2 className="w-3 h-3" /> Duyệt
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleConfirmOrder(o.id, 'cancel')}
                          className="h-7 px-2 text-[11px] text-rose-600"
                        >
                          <XCircle className="w-3 h-3" /> Hủy
                        </Button>
                      </>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteOrder(o.id, o.orderCode)}
                      className="h-7 px-2 text-[11px] text-rose-600 hover:bg-rose-50"
                      title="Xóa bill"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quyền truy cập hiện có */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-200">
          <h3 className="text-xs font-bold uppercase font-mono text-slate-700">
            Học viên đang sở hữu khóa học ({enrollments.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-mono text-[10px]">
              <tr>
                <th className="py-2.5 px-4">Email</th>
                <th className="py-2.5 px-4">Khóa học</th>
                <th className="py-2.5 px-4">Nguồn</th>
                <th className="py-2.5 px-4 text-right">Thu hồi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {enrollments.map((en) => (
                <tr key={en.id}>
                  <td className="py-2.5 px-4">{en.user?.email}</td>
                  <td className="py-2.5 px-4 font-medium">{en.course?.title}</td>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500">{en.source}</td>
                  <td className="py-2.5 px-4 text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRevoke(en.id)}
                      className="text-rose-600 h-7 px-2 text-[11px]"
                    >
                      Thu hồi
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function AdminReportsTab() {
  const [reports, setReports] = useState<any[]>([]);
  const [syncLogs, setSyncLogs] = useState<any[]>([]);
  const [urlInputs, setUrlInputs] = useState<Record<string, string>>({});

  const load = async () => {
    const [rRes, lRes] = await Promise.all([
      fetch('/api/admin/reports'),
      fetch('/api/admin/drive/logs'),
    ]);
    if (rRes.ok) setReports(await rRes.json());
    if (lRes.ok) setSyncLogs(await lRes.json());
  };

  useEffect(() => {
    load();
  }, []);

  const handleResolve = async (reportId: string) => {
    const res = await fetch(`/api/admin/reports/${reportId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        status: 'resolved',
        newLessonUrl: urlInputs[reportId] || undefined,
      }),
    });
    if (res.ok) load();
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase font-mono text-slate-700 flex items-center gap-2">
            <Flag className="w-3.5 h-3.5 text-rose-500" /> Báo lỗi bài học từ học viên
          </h3>
          <Button variant="ghost" size="sm" onClick={load} className="text-xs gap-1">
            <RefreshCw className="w-3 h-3" /> Làm mới
          </Button>
        </div>
        <div className="divide-y divide-slate-100">
          {reports.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">Không có báo lỗi nào.</div>
          ) : (
            reports.map((r) => (
              <div key={r.id} className="p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <span className="font-bold text-slate-900">{r.lesson?.title}</span>
                    <span className="text-slate-400"> • {r.course?.title}</span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                      r.status === 'open' ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {r.status === 'open' ? 'Chờ xử lý' : 'Đã xong'}
                  </span>
                </div>
                <p className="text-slate-600">
                  Người báo: <strong>{r.user?.email}</strong> • Lý do: <strong>{r.reason}</strong>
                  {r.description ? ` — "${r.description}"` : ''}
                </p>
                {r.status === 'open' && (
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      value={urlInputs[r.id] || ''}
                      onChange={(e) => setUrlInputs((p) => ({ ...p, [r.id]: e.target.value }))}
                      placeholder="Dán link Google Drive / video mới để thay thế (giữ nguyên tiến độ)..."
                      className="flex-1 h-8 bg-slate-50 border border-slate-200 rounded-lg px-3 text-xs"
                    />
                    <Button variant="primary" size="sm" onClick={() => handleResolve(r.id)} className="h-8 text-xs">
                      Cập nhật & Đánh dấu đã xong
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>

      {/* Nhật ký đồng bộ Google Drive */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-4 py-3 border-b border-slate-200">
          <h3 className="text-xs font-bold uppercase font-mono text-slate-700">
            Nhật ký đồng bộ Google Drive
          </h3>
        </div>
        <div className="divide-y divide-slate-100 text-xs">
          {syncLogs.length === 0 ? (
            <div className="py-6 text-center text-slate-400">Chưa có lịch sử đồng bộ Drive.</div>
          ) : (
            syncLogs.map((log) => (
              <div key={log.id} className="p-3.5 flex items-center justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-900">{log.course?.title}</span>
                  <p className="text-[11px] text-slate-500">{log.summary}</p>
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  {new Date(log.createdAt).toLocaleString('vi-VN')}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function AdminOverviewTab({
  courses,
  onNavigateTab,
}: {
  courses: any[];
  onNavigateTab: (tab: 'courses' | 'combos' | 'orders' | 'users' | 'reports' | 'settings') => void;
}) {
  const [stats, setStats] = useState<any>(null);
  const [revenueData, setRevenueData] = useState<any>(null);
  const [openReportsCount, setOpenReportsCount] = useState(0);

  useEffect(() => {
    fetch('/api/stats')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setStats(d))
      .catch(() => {});
    fetch('/api/admin/revenue')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => d && setRevenueData(d))
      .catch(() => {});
    fetch('/api/admin/reports')
      .then((r) => (r.ok ? r.json() : []))
      .then((list) => {
        if (Array.isArray(list)) {
          setOpenReportsCount(list.filter((x: any) => x.status === 'open').length);
        }
      })
      .catch(() => {});
  }, []);

  const freeCount = courses.filter((c) => c.isFree).length;
  const paidCount = courses.filter((c) => !c.isFree).length;

  return (
    <div className="space-y-6">
      {/* Thẻ Doanh thu nổi bật */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-gradient-to-br from-blue-600 to-indigo-700 text-white rounded-2xl p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs text-blue-100 font-medium">Tổng doanh thu kích hoạt</p>
            <p className="text-2xl font-bold mt-1">
              {revenueData ? formatVnd(revenueData.totalRevenue) : '0đ'}
            </p>
            <p className="text-[11px] text-blue-100 mt-1">
              {revenueData?.totalPaidActivations ?? 0} lượt kích hoạt thành công
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
            <Wallet className="w-6 h-6 text-white" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-medium">Doanh thu tháng này</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">
              {revenueData ? formatVnd(revenueData.monthRevenue) : '0đ'}
            </p>
            <p className="text-[11px] text-emerald-600 font-medium mt-1">
              Hôm nay: {revenueData ? formatVnd(revenueData.todayRevenue) : '0đ'}
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5 text-emerald-600" />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-500 font-medium">Tổng tài khoản học viên</p>
            <p className="text-2xl font-bold text-slate-900 mt-1">{stats?.totalUsers ?? '—'}</p>
            <p className="text-[11px] text-slate-500 mt-1">
              Đang học: <strong>{stats?.activeLearners ?? 0}</strong> • {courses.length} khóa ({freeCount} Free, {paidCount} Có phí)
            </p>
          </div>
          <div className="w-11 h-11 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5 text-indigo-600" />
          </div>
        </div>
      </div>

      {/* Bảng Doanh thu theo từng khóa học & Báo lỗi */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase font-mono text-slate-700">
              Doanh thu theo khóa học / Combo
            </h3>
            <span className="text-[11px] text-slate-400">Sau kích hoạt</span>
          </div>
          <div className="divide-y divide-slate-100 text-xs">
            {!revenueData || revenueData.revenueByCourse?.length === 0 ? (
              <div className="py-8 text-center text-slate-400">
                Chưa có lượt kích hoạt khóa học có phí nào.
              </div>
            ) : (
              revenueData.revenueByCourse.map((item: any) => (
                <div key={item.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">{item.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {item.count} lượt kích hoạt • {item.type === 'combo' ? 'Combo' : 'Khóa lẻ'}
                    </p>
                  </div>
                  <span className="font-bold text-blue-600 shrink-0">{formatVnd(item.revenue)}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase font-mono text-slate-700">
              Kích hoạt thành công gần nhất
            </h3>
            <button
              onClick={() => onNavigateTab('orders')}
              className="text-[11px] text-blue-600 hover:underline font-medium cursor-pointer"
            >
              Xem tất cả &rarr;
            </button>
          </div>
          <div className="divide-y divide-slate-100 text-xs max-h-64 overflow-y-auto">
            {!revenueData || revenueData.recentTransactions?.length === 0 ? (
              <div className="py-8 text-center text-slate-400">
                Chưa có giao dịch kích hoạt thành công.
              </div>
            ) : (
              revenueData.recentTransactions.map((tx: any) => (
                <div key={tx.id} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 truncate">
                      {tx.course?.title || tx.combo?.title || 'Khóa học'}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {tx.user?.email} • {tx.paymentMethod === 'admin_grant' ? 'Admin mở khóa' : 'Thanh toán QR'}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-bold text-emerald-600">+{formatVnd(tx.amount)}</p>
                    <p className="text-[10px] text-slate-400">
                      {new Date(tx.paidAt || tx.createdAt).toLocaleDateString('vi-VN')}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Thao tác nhanh & Tình trạng hệ thống
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Hiện có <strong>{openReportsCount}</strong> báo lỗi chờ xử lý • Tổng {stats?.totalLessons ?? 0} bài học.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => onNavigateTab('orders')} className="text-xs">
            Cấp quyền theo Email
          </Button>
          <Button variant="secondary" size="sm" onClick={() => onNavigateTab('users')} className="text-xs">
            Danh sách học viên
          </Button>
          <Button variant="secondary" size="sm" onClick={() => onNavigateTab('reports')} className="text-xs">
            Xử lý báo lỗi ({openReportsCount})
          </Button>
        </div>
      </div>
    </div>
  );
}

export function AdminUsersTab({
  onQuickGrantEmail,
}: {
  onQuickGrantEmail: (email: string) => void;
}) {
  const [users, setUsers] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<'all' | 'paid' | 'free_only'>('all');
  const [loading, setLoading] = useState(true);

  const loadUsers = async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/admin/users');
      if (res.ok) setUsers(await res.json());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const filtered = users.filter((u) => {
    if (filterMode === 'paid' && (u._count?.enrollments ?? 0) === 0) return false;
    if (filterMode === 'free_only' && (u._count?.enrollments ?? 0) > 0) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      String(u.email || '').toLowerCase().includes(q) ||
      String(u.name || '').toLowerCase().includes(q)
    );
  });

  const handleExportCsv = () => {
    const headers = ['Ten', 'Email', 'Vai tro', 'So khoa da mo', 'Tong chi tieu', 'Bai da hoc', 'Ngay tham gia'];
    const rows = filtered.map((u) => [
      `"${String(u.name || '').replace(/"/g, '""')}"`,
      u.email,
      u.role,
      u._count?.enrollments ?? 0,
      u.totalSpent ?? 0,
      u._count?.progress ?? 0,
      new Date(u.createdAt).toLocaleDateString('vi-VN'),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hoc-vien-coursefree-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Danh Sách Người Dùng ({users.length})</h3>
            <p className="text-[11px] text-slate-500">
              Quản lý toàn bộ học viên đã đăng nhập Google, khóa học đã mở và tổng chi tiêu
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative w-full sm:w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo email hoặc tên..."
                className="w-full h-8 bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 text-xs outline-none focus:border-blue-500"
              />
            </div>
            <Button variant="outline" size="sm" onClick={handleExportCsv} className="h-8 text-xs gap-1.5">
              <Download className="w-3.5 h-3.5" /> Xuất CSV
            </Button>
            <Button variant="ghost" size="sm" onClick={loadUsers} className="h-8 text-xs gap-1">
              <RefreshCw className="w-3 h-3" />
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {[
            { id: 'all', label: `Tất cả (${users.length})` },
            { id: 'paid', label: `Đã mở khóa có phí (${users.filter((u) => (u._count?.enrollments ?? 0) > 0).length})` },
            { id: 'free_only', label: `Chưa mua khóa (${users.filter((u) => (u._count?.enrollments ?? 0) === 0).length})` },
          ].map((m) => (
            <button
              key={m.id}
              onClick={() => setFilterMode(m.id as any)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                filterMode === m.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-mono text-[10px]">
              <tr>
                <th className="py-3 px-4">Người dùng</th>
                <th className="py-3 px-4">Khóa đã kích hoạt</th>
                <th className="py-3 px-4">Tổng chi tiêu</th>
                <th className="py-3 px-4">Bài đã học</th>
                <th className="py-3 px-4">Ngày tham gia</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Đang tải danh sách người dùng...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-400">
                    Không tìm thấy người dùng phù hợp.
                  </td>
                </tr>
              ) : (
                filtered.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        {u.image ? (
                          <img
                            src={u.image}
                            alt={u.name}
                            className="w-7 h-7 rounded-full border border-slate-200 object-cover shrink-0"
                          />
                        ) : null}
                        <div>
                          <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                            <span>{u.name}</span>
                            {u.role === 'admin' && (
                              <span className="px-1.5 py-0.2 rounded text-[9px] font-mono bg-blue-50 text-blue-700 border border-blue-200">
                                ADMIN
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500">{u.email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      {Array.isArray(u.enrollments) && u.enrollments.length > 0 ? (
                        <div className="flex flex-wrap gap-1 max-w-xs">
                          {u.enrollments.map((e: any) => (
                            <span
                              key={e.id}
                              className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-medium"
                            >
                              {e.course?.title}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">Chưa mở khóa</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      {u.totalSpent > 0 ? formatVnd(u.totalSpent) : '0đ'}
                    </td>
                    <td className="py-3 px-4 font-mono">{u._count?.progress ?? 0} bài</td>
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                      {new Date(u.createdAt).toLocaleDateString('vi-VN')}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => onQuickGrantEmail(u.email)}
                        className="h-7 text-[11px] gap-1 font-semibold"
                      >
                        <KeyRound className="w-3 h-3 text-blue-600" />
                        Cấp khóa học
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

