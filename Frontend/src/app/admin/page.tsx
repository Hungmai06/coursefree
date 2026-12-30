'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Sliders,
  Plus,
  Trash2,
  Edit,
  ShieldAlert,
  X,
  BookOpen,
  Bot,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Sparkles,
  Send,
  MessageSquare,
  Save,
  HardDrive,
  RefreshCw,
  LayoutDashboard,
  Package,
  KeyRound,
  Users,
  Flag,
  Settings,
  Search,
  Upload,
  Image as ImageIcon,
  CheckCircle2,
  AlertTriangle,
  GraduationCap,
} from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { Button } from '@/components/ui/Button';
import { useDialog } from '@/components/ui/DialogProvider';
import {
  AdminCombosTab,
  AdminOrdersTab,
  AdminReportsTab,
  AdminOverviewTab,
  AdminUsersTab,
} from '@/components/admin/AdminExtraTabs';
import { AdminMediaTab } from '@/components/admin/AdminMediaTab';
import { EnglishModules } from '@/components/admin/GrammarAdmin';
import { AdminEnglishTab } from '@/components/admin/AdminEnglishTab';
import { formatVnd } from '@/lib/utils';

const AI_PROMPT_TEMPLATE = `Bạn là AI chuyên phân tích và sắp xếp cấu trúc khóa học.

Đầu vào là danh sách chương, thư mục, bài học, danh sách file Google Drive hoặc văn bản tự do.

Hãy chuyển đổi thành JSON theo các quy tắc sau:

1. Cấu trúc mỗi node:
  - type: "chapter", "folder" hoặc "lesson"
  - title: tên chương/thư mục/bài học (làm sạch tên, giữ số thứ tự bài học rõ ràng; bỏ đuôi .mp4/.webm ở video bài giảng, nhưng GIỮ nguyên đuôi đối với tài liệu như .pdf, .docx, .xlsx, .pptx, .zip nếu cần nhận diện)
  - fileType (chỉ dùng ở lesson): gán đúng loại nội dung: "video" (cho file .mp4/.webm/video bài giảng), "pdf", "docx", "xlsx", "pptx", "archive" (cho .zip/.rar), "audio", "image" hoặc "link" (nếu là tài liệu chung)
  - url: chỉ có ở lesson (nếu có link; nếu không có link thì bỏ trường url)
  - children: mảng các node con (chỉ dùng cho chapter hoặc folder; tuyệt đối không dùng type "folder" cho file đơn lẻ như .mp4, .pdf, .zip)

2. Quy tắc sắp xếp THỨ TỰ VIDEO & BÀI HỌC (Rất quan trọng):
  - Sắp xếp theo thứ tự số tự nhiên tăng dần (ví dụ: Bài 1, Bài 2, ..., Bài 9, Bài 10; không xếp Bài 10 trước Bài 2).
  - Các video giới thiệu / tổng quan / cài đặt môi trường (Intro, Overview, Setup, Buổi 0, Bài 0) luôn đặt lên đầu chương hoặc đầu khóa.
  - Nếu có nhiều phần trong một bài (Part 1, Part 2 / P1, P2 / Phần 1, Phần 2), xếp đúng thứ tự tăng dần.
  - Video chữa bài tập / đáp án / source code / tài liệu đi kèm của bài nào thì đặt ngay sau bài đó (hoặc gom vào folder "Tài liệu" / "Source" hợp lý).
  - Nếu dữ liệu đầu vào đã đánh số chương/bài chuẩn, giữ đúng trình tự logic học từ cơ bản đến nâng cao.

3. Quy tắc CHIA CHƯƠNG & THƯ MỤC HỢP LÝ:
  - Tầng ngoài cùng ưu tiên chia thành các "chapter" rõ ràng theo lộ trình, chủ đề hoặc module (tránh dồn toàn bộ hàng chục video vào chung một cấp gây khó học).
  - Nếu đầu vào chỉ là danh sách bài học rời chưa chia chương, hãy tự nhóm hợp lý thành các chapter theo chủ đề hoặc giai đoạn (ví dụ mỗi chương khoảng 5-15 bài liên quan).
  - Dùng "folder" (hỗ trợ lồng nhau không giới hạn) cho các nhóm bài phụ, nhóm thực hành, bộ tài liệu hoặc thư mục con thực sự có từ 2 mục trở lên; không tạo folder thừa chỉ chứa 1 file duy nhất trừ khi đó là mục Source/Tài liệu đặc thù.

4. Định dạng đầu ra:
  - Chỉ trả về JSON hợp lệ, không giải thích, không dùng Markdown.

Ví dụ:

Input:
Chương 1: Nhập môn
- Bài 10: Tổng kết chương
https://example.com/10
- Bài 1: Giới thiệu khóa học.mp4
https://example.com/1
- Bài 2: Cài đặt công cụ.mp4
https://example.com/2
- Source
  - Demo 1
  https://example.com/demo1

Output:
{
  "title": "Khóa học",
  "children": [
    {
      "type": "chapter",
      "title": "Chương 1: Nhập môn",
      "children": [
        {
          "type": "lesson",
          "title": "Bài 1: Giới thiệu khóa học",
          "url": "https://example.com/1"
        },
        {
          "type": "lesson",
          "title": "Bài 2: Cài đặt công cụ",
          "url": "https://example.com/2"
        },
        {
          "type": "lesson",
          "title": "Bài 10: Tổng kết chương",
          "url": "https://example.com/10"
        },
        {
          "type": "folder",
          "title": "Source",
          "children": [
            {
              "type": "lesson",
              "title": "Demo 1",
              "url": "https://example.com/demo1"
            }
          ]
        }
      ]
    }
  ]
}`;

export default function AdminPage() {
  const { user, isAdmin } = useAuth();
  const { showAlert, showConfirm } = useDialog();
  const [courses, setCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [adminTab, setAdminTab] = useState<'overview' | 'courses' | 'combos' | 'orders' | 'users' | 'reports' | 'media' | 'english' | 'settings'>('courses');
  const [uploadingThumb, setUploadingThumb] = useState(false);
  const [courseTypeFilter, setCourseTypeFilter] = useState<'all' | 'free' | 'paid'>('all');
  const [courseSearch, setCourseSearch] = useState('');
  const [prefillGrantEmail, setPrefillGrantEmail] = useState('');
  const [editingCourse, setEditingCourse] = useState<any | null>(null);
  const [savingQuickEdit, setSavingQuickEdit] = useState(false);

  // New course state (mặc định khóa học có phí 29.000đ)
  const [newCourse, setNewCourse] = useState({
    title: '',
    category: 'Lập trình',
    description: '',
    thumbnail: '',
    isFree: false,
    price: '29000',
    originalPrice: '',
    previewTitle: 'Video Học Thử',
    previewUrl: '',
  });
  const [isCustomCategory, setIsCustomCategory] = useState(false);
  const [customCategoryName, setCustomCategoryName] = useState('');
  const [managedCategories, setManagedCategories] = useState<{ name: string; count: number }[]>([]);
  const [newCategoryInput, setNewCategoryInput] = useState('');
  const [adminCoursePage, setAdminCoursePage] = useState(1);
  const ADMIN_COURSES_PER_PAGE = 15;

  // Drive Scan state
  const [driveUrl, setDriveUrl] = useState('');
  const [driveScanning, setDriveScanning] = useState(false);
  const [driveScanInfo, setDriveScanInfo] = useState<{
    folderId: string;
    tree: any[];
    totalLessons: number;
    totalDuration: string | null;
    duplicatesSkipped: number;
  } | null>(null);
  const [driveScanError, setDriveScanError] = useState('');

  // AI Structure JSON state
  const [structureJson, setStructureJson] = useState('');
  const [showPromptDetails, setShowPromptDetails] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Community & Contact Links state
  const [zaloUrl, setZaloUrl] = useState('');
  const [telegramUrl, setTelegramUrl] = useState('');
  const [contactPageUrl, setContactPageUrl] = useState('');
  const [savingCommunity, setSavingCommunity] = useState(false);
  const [communitySaved, setCommunitySaved] = useState(false);

  // Toast thông báo tiếng Việt cho toàn bộ trang Admin
  const [toast, setToast] = useState<{ message: string; type: 'error' | 'success' } | null>(null);
  const showToast = (message: string, type: 'error' | 'success' = 'error') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const parseApiResponse = async (res: Response, fallbackError: string) => {
    const rawText = await res.text();
    let data: any = null;
    try {
      data = rawText ? JSON.parse(rawText) : null;
    } catch {
      data = null;
    }

    if (!res.ok) {
      const serverMsg = data?.error || data?.message;
      if (serverMsg) {
        throw new Error(serverMsg);
      }
      if (res.status >= 500) {
        throw new Error(`Lỗi máy chủ (${res.status}): Hệ thống Backend đang gặp sự cố hoặc chưa kết nối được.`);
      }
      throw new Error(`${fallbackError} (Mã lỗi ${res.status})`);
    }
    return data;
  };

  const loadCourses = async () => {
    try {
      setLoading(true);
      const [res, catRes] = await Promise.all([
        fetch('/api/courses'),
        fetch('/api/categories?mode=all', { cache: 'no-store' }),
      ]);
      const data = await parseApiResponse(res, 'Không thể tải danh sách khóa học');
      setCourses(Array.isArray(data) ? data : []);
      if (catRes.ok) {
        const cats = await catRes.json();
        if (Array.isArray(cats)) {
          setManagedCategories(cats.filter((c: any) => c.name && c.name !== 'Tất cả'));
        }
      }
    } catch (e: any) {
      console.error(e);
      showToast(e?.message || 'Không thể tải danh sách khóa học từ máy chủ.');
    } finally {
      setLoading(false);
    }
  };

  const handleAddCategoryQuick = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newCategoryInput.trim();
    if (!name) return;
    try {
      const res = await fetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      await parseApiResponse(res, 'Không thể tạo danh mục');
      setNewCategoryInput('');
      showToast(`Đã thêm danh mục "${name}".`, 'success');
      loadCourses();
    } catch (err: any) {
      showToast(err?.message || 'Không thể tạo danh mục.');
    }
  };

  const handleDeleteCategory = async (catName: string) => {
    const ok = await showConfirm({
      title: 'Xóa danh mục',
      message: `Bạn có chắc chắn muốn xóa danh mục "${catName}"? Nếu có khóa học thuộc danh mục này, chúng sẽ tự động chuyển về "Khác".`,
      confirmText: 'Xóa danh mục',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      const res = await fetch(`/api/categories/${encodeURIComponent(catName)}`, {
        method: 'DELETE',
      });
      await parseApiResponse(res, 'Không thể xóa danh mục');
      showToast(`Đã xóa danh mục "${catName}".`, 'success');
      loadCourses();
    } catch (err: any) {
      showToast(err?.message || 'Không thể xóa danh mục.');
    }
  };

  const loadCommunityConfig = async () => {
    try {
      const res = await fetch('/api/config/community', { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setZaloUrl(data.zaloUrl || '');
        setTelegramUrl(data.telegramUrl || '');
        setContactPageUrl(data.contactPageUrl || '');
      }
    } catch (e) {}
  };

  useEffect(() => {
    loadCourses();
    loadCommunityConfig();
  }, []);

  const handleSaveCommunity = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setSavingCommunity(true);
      const res = await fetch('/api/config/community', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ zaloUrl, telegramUrl, contactPageUrl }),
      });
      const data = await parseApiResponse(res, 'Không thể lưu cấu hình cộng đồng');
      if (data) {
        setZaloUrl(data.zaloUrl ?? zaloUrl);
        setTelegramUrl(data.telegramUrl ?? telegramUrl);
        setContactPageUrl(data.contactPageUrl ?? contactPageUrl);
      }
      setCommunitySaved(true);
      showToast('Đã lưu cài đặt link cộng đồng & liên hệ.', 'success');
      setTimeout(() => setCommunitySaved(false), 3000);
    } catch (e: any) {
      console.error(e);
      showToast(e?.message || 'Không thể lưu cài đặt cộng đồng.');
    } finally {
      setSavingCommunity(false);
    }
  };

  // Tổng hợp tất cả danh mục chuẩn đa ngành
  const existingCategories = useMemo(() => {
    const fromApi = managedCategories.map((c) => c.name);
    if (fromApi.length > 0) {
      return Array.from(new Set([...fromApi, ...courses.map((c) => c.category).filter(Boolean)]));
    }
    return Array.from(
      new Set([
        'Kế toán',
        'Marketing',
        'Kinh doanh',
        'Lập trình',
        'AI',
        'Ngoại ngữ',
        'Thiết kế',
        'Tin học văn phòng',
        'Khác',
        ...courses.map((c) => c.category).filter(Boolean),
      ])
    );
  }, [managedCategories, courses]);

  const filteredAdminCourses = useMemo(() => {
    return courses
      .filter((c) =>
        courseTypeFilter === 'all' ? true : courseTypeFilter === 'free' ? c.isFree : !c.isFree
      )
      .filter((c) =>
        !courseSearch.trim()
          ? true
          : c.title.toLowerCase().includes(courseSearch.trim().toLowerCase())
      );
  }, [courses, courseTypeFilter, courseSearch]);

  const adminTotalPages = Math.max(1, Math.ceil(filteredAdminCourses.length / ADMIN_COURSES_PER_PAGE));
  const paginatedAdminCourses = useMemo(() => {
    const safePage = Math.min(adminCoursePage, adminTotalPages);
    const start = (safePage - 1) * ADMIN_COURSES_PER_PAGE;
    return filteredAdminCourses.slice(start, start + ADMIN_COURSES_PER_PAGE);
  }, [filteredAdminCourses, adminCoursePage, adminTotalPages]);

  useEffect(() => {
    setAdminCoursePage(1);
  }, [courseSearch, courseTypeFilter]);

  // Kiểm tra tính hợp lệ của JSON do AI tạo (dùng chung cho Tạo mới & Chỉnh sửa)
  const analyzeStructureJson = (rawInput: string) => {
    const raw = rawInput.trim();
    if (!raw) return null;

    try {
      const parsed = JSON.parse(raw);
      const nodes = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.children)
        ? parsed.children
        : [];

      let chapters = 0;
      let folders = 0;
      let lessons = 0;

      const traverse = (items: any[]) => {
        for (const it of items) {
          if (it.type === 'chapter') chapters++;
          else if (it.type === 'folder') folders++;
          else if (it.type === 'lesson') lessons++;
          if (it.children && Array.isArray(it.children)) {
            traverse(it.children);
          }
        }
      };
      traverse(nodes);

      return {
        valid: true as const,
        title: parsed.title || null,
        chapters,
        folders,
        lessons,
        totalNodes: chapters + folders + lessons,
      };
    } catch {
      return {
        valid: false as const,
        error: 'JSON chưa đúng cú pháp. Vui lòng kiểm tra lại.',
      };
    }
  };

  const jsonAnalysis = useMemo(() => analyzeStructureJson(structureJson), [structureJson]);
  const editJsonAnalysis = useMemo(
    () => analyzeStructureJson(editingCourse?.structureJson || ''),
    [editingCourse?.structureJson]
  );

  const handleLoadCurrentJson = async () => {
    if (!editingCourse) return;
    try {
      const res = await fetch(`/api/courses/${editingCourse.id}`);
      const data = await parseApiResponse(res, 'Không thể tải cấu trúc bài học hiện tại');
      const simplifyTree = (nodes: any[]): any[] =>
        (nodes || []).map((n) => {
          const item: any = { type: n.type, title: n.title };
          if (n.type === 'lesson' && n.url) item.url = n.url;
          if (n.children && n.children.length > 0) {
            item.children = simplifyTree(n.children);
          }
          return item;
        });
      const jsonObj = {
        title: data.title || editingCourse.title,
        children: simplifyTree(data.tree || []),
      };
      setEditingCourse((prev: any) =>
        prev ? { ...prev, structureJson: JSON.stringify(jsonObj, null, 2) } : prev
      );
      showToast('Đã tải cấu trúc JSON hiện tại của khóa học.', 'success');
    } catch (err: any) {
      showToast(err?.message || 'Không thể tải cấu trúc JSON hiện tại.');
    }
  };

  // Tự động điền tiêu đề từ JSON nếu tiêu đề đang trống
  const handleJsonChange = (val: string) => {
    setStructureJson(val);
    try {
      const parsed = JSON.parse(val.trim());
      if (parsed.title && !newCourse.title.trim()) {
        setNewCourse((prev) => ({ ...prev, title: parsed.title }));
      }
    } catch {
      // ignore parse error
    }
  };

  const handleCopyPrompt = () => {
    navigator.clipboard.writeText(AI_PROMPT_TEMPLATE);
    setCopiedPrompt(true);
    setTimeout(() => setCopiedPrompt(false), 2000);
  };

  const handleScanDrive = async () => {
    if (!driveUrl.trim()) return;
    setDriveScanning(true);
    setDriveScanError('');
    setDriveScanInfo(null);
    try {
      const res = await fetch('/api/admin/drive/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ driveUrl: driveUrl.trim() }),
      });
      const data = await parseApiResponse(res, 'Không thể quét thư mục Google Drive');
      setDriveScanInfo(data);
      if (data?.folderName && !newCourse.title.trim()) {
        setNewCourse((prev) => ({ ...prev, title: data.folderName }));
      }
    } catch (e: any) {
      const msg = e?.message || 'Lỗi kết nối khi quét Google Drive';
      setDriveScanError(msg);
      showToast(msg);
    } finally {
      setDriveScanning(false);
    }
  };

  const handleSyncDriveCourse = async (courseId: string) => {
    try {
      const res = await fetch(`/api/admin/drive/sync/${courseId}`, { method: 'POST' });
      const data = await parseApiResponse(res, 'Đồng bộ Google Drive thất bại');
      await showAlert({
        title: 'Đồng bộ Google Drive',
        message: `Đồng bộ thành công: +${data.addedCount} mới, ${data.updatedCount} cập nhật, ${data.removedCount} file ẩn.`,
        variant: 'success',
      });
      loadCourses();
    } catch (e: any) {
      const msg = e?.message || 'Đồng bộ Drive thất bại.';
      showToast(msg);
      await showAlert({
        title: 'Đồng bộ thất bại',
        message: msg,
        variant: 'danger',
      });
    }
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourse.title.trim()) return;

    const finalCategory = isCustomCategory
      ? customCategoryName.trim()
      : newCourse.category;

    if (!finalCategory) {
      await showAlert({
        title: 'Thiếu danh mục',
        message: 'Vui lòng nhập hoặc chọn danh mục cho khóa học.',
        variant: 'warning',
      });
      return;
    }

    try {
      setIsSubmitting(true);
      const res = await fetch('/api/courses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: newCourse.title.trim(),
          category: finalCategory,
          description: newCourse.description.trim(),
          thumbnail: newCourse.thumbnail.trim() || undefined,
          isFree: newCourse.isFree,
          price: newCourse.isFree ? 0 : Number(newCourse.price) || 29000,
          originalPrice:
            !newCourse.isFree && newCourse.originalPrice
              ? Number(newCourse.originalPrice)
              : null,
          driveFolderId: driveScanInfo?.folderId || undefined,
          duration: driveScanInfo?.totalDuration || undefined,
          tree: driveScanInfo?.tree || undefined,
          structureJson: !driveScanInfo ? structureJson.trim() || undefined : undefined,
          previewLesson: newCourse.previewUrl.trim()
            ? {
                title: newCourse.previewTitle.trim() || 'Video Học Thử',
                url: newCourse.previewUrl.trim(),
              }
            : undefined,
        }),
      });

      await parseApiResponse(res, 'Không thể tạo khóa học mới');
      setShowAddModal(false);
      setNewCourse({
        title: '',
        category: finalCategory,
        description: '',
        thumbnail: '',
        isFree: false,
        price: '29000',
        originalPrice: '',
        previewTitle: 'Video Học Thử',
        previewUrl: '',
      });
      setDriveUrl('');
      setDriveScanInfo(null);
      setDriveScanError('');
      setStructureJson('');
      setIsCustomCategory(false);
      setCustomCategoryName('');
      showToast('Tạo khóa học mới thành công!', 'success');
      loadCourses();
    } catch (err: any) {
      console.error(err);
      const msg = err?.message || 'Có lỗi xảy ra khi tạo khóa học.';
      showToast(msg);
      await showAlert({
        title: 'Lỗi tạo khóa học',
        message: msg,
        variant: 'danger',
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteCourse = async (id: string, title: string) => {
    const ok = await showConfirm({
      title: 'Xóa khóa học',
      message: `Bạn có chắc chắn muốn xóa khóa học "${title}"?`,
      confirmText: 'Xóa khóa học',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      const res = await fetch(`/api/courses/${id}`, { method: 'DELETE' });
      await parseApiResponse(res, 'Không thể xóa khóa học');
      showToast(`Đã xóa khóa học "${title}".`, 'success');
      loadCourses();
    } catch (err: any) {
      console.error(err);
      showToast(err?.message || 'Không thể xóa khóa học.');
    }
  };

  const handleUploadThumbnail = async (
    file: File | undefined,
    onDone: (relativeUrl: string) => void
  ) => {
    if (!file) return;
    setUploadingThumb(true);
    try {
      const form = new FormData();
      form.append('image', file);
      const res = await fetch('/api/admin/upload-image', { method: 'POST', body: form });
      const data = await parseApiResponse(res, 'Không thể tải ảnh lên máy chủ');
      if (data?.url) {
        onDone(data.url);
        showToast('Tải ảnh lên thành công!', 'success');
      } else {
        throw new Error('Máy chủ không trả về đường dẫn ảnh.');
      }
    } catch (err: any) {
      console.error(err);
      const msg = err?.message || 'Không thể tải ảnh lên.';
      showToast(msg);
      await showAlert({
        title: 'Upload ảnh thất bại',
        message: msg,
        variant: 'danger',
      });
    } finally {
      setUploadingThumb(false);
    }
  };

  const handleSaveQuickEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCourse) return;
    try {
      setSavingQuickEdit(true);
      const res = await fetch(`/api/courses/${editingCourse.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: editingCourse.title,
          category: editingCourse.category,
          description: editingCourse.description || '',
          thumbnail: editingCourse.thumbnail || '',
          isFree: Boolean(editingCourse.isFree),
          price: editingCourse.isFree ? 0 : Math.max(0, Number(editingCourse.price) || 29000),
          originalPrice:
            !editingCourse.isFree && editingCourse.originalPrice
              ? Math.max(0, Number(editingCourse.originalPrice))
              : null,
          structureJson: editingCourse.structureJson?.trim() || undefined,
          previewLesson: editingCourse.previewUrl?.trim()
            ? {
                title: editingCourse.previewTitle?.trim() || 'Video Học Thử',
                url: editingCourse.previewUrl.trim(),
              }
            : undefined,
        }),
      });
      await parseApiResponse(res, 'Không thể cập nhật thông tin khóa học');
      setEditingCourse(null);
      showToast('Đã cập nhật thông tin khóa học!', 'success');
      loadCourses();
    } catch (err: any) {
      console.error(err);
      const msg = err?.message || 'Không thể cập nhật thông tin khóa học.';
      showToast(msg);
      await showAlert({
        title: 'Cập nhật thất bại',
        message: msg,
        variant: 'danger',
      });
    } finally {
      setSavingQuickEdit(false);
    }
  };

  // Nếu chưa đăng nhập Admin hoặc không phải maivanhung0604@gmail.com
  if (!isAdmin) {
    return (
      <div className="p-8 max-w-lg mx-auto my-16 bg-white border border-slate-200 rounded-2xl text-center space-y-4 shadow-sm">
        <div className="w-14 h-14 rounded-full bg-rose-50 border border-rose-200 flex items-center justify-center mx-auto text-rose-600 shadow-xs">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h2 className="text-lg font-bold text-slate-900">Yêu Cầu Quyền Quản Trị (Admin)</h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          Trang quản trị chỉ dành riêng cho tài khoản Google có email <strong>maivanhung0604@gmail.com</strong>.
          {user ? ` Tài khoản hiện tại (${user.email}) là Học Viên.` : ' Bạn chưa đăng nhập.'}
        </p>
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2">
          <Link href="/">
            <Button variant="secondary" size="sm" className="shadow-xs font-semibold">
              Quay về Trang chủ
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6 animate-in fade-in duration-150 text-slate-900">
      {toast && (
        <div
          className={`fixed top-5 right-5 z-[100] max-w-md px-4 py-3 rounded-xl shadow-lg border text-xs font-semibold flex items-center gap-2.5 animate-in fade-in slide-in-from-top-2 duration-150 ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
          )}
          <span className="leading-snug">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-slate-200">
        <div>
          <h1 className="text-xl lg:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Sliders className="w-5 h-5 text-blue-600" />
            Trung Tâm Quản Trị Admin
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Quản lý khóa học Free & Có phí, học viên, cấp quyền, báo lỗi và đồng bộ Google Drive
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            setIsCustomCategory(false);
            setCustomCategoryName('');
            setStructureJson('');
            setDriveUrl('');
            setDriveScanInfo(null);
            setDriveScanError('');
            setShowAddModal(true);
          }}
          className="gap-1.5 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          Thêm Khóa Học Mới
        </Button>
      </div>

      {/* Bố cục Tab Cột Dọc bên trái + Nội dung bên phải */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Vertical Tabs Sidebar */}
        <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-2xl p-2.5 shadow-xs lg:sticky lg:top-20 flex lg:flex-col gap-1 overflow-x-auto">
          {[
            { id: 'overview', label: 'Tổng quan hệ thống', icon: LayoutDashboard },
            { id: 'courses', label: `Khóa học (${courses.length})`, icon: BookOpen },
            { id: 'combos', label: 'Combo khóa học', icon: Package },
            { id: 'english', label: 'Học tiếng Anh', icon: GraduationCap },
            { id: 'orders', label: 'Đơn hàng & Cấp quyền', icon: KeyRound },
            { id: 'users', label: 'Học viên', icon: Users },
            { id: 'reports', label: 'Báo lỗi & Drive Logs', icon: Flag },
            { id: 'media', label: 'Lưu trữ & Hình ảnh', icon: ImageIcon },
            { id: 'settings', label: 'Cộng đồng & Liên hệ', icon: Settings },
          ].map((t) => {
            const Icon = t.icon;
            const isActive = adminTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setAdminTab(t.id as any)}
                className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer shrink-0 lg:w-full text-left ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </aside>

        {/* Main Content Area */}
        <div className="lg:col-span-9 min-w-0 space-y-6">
          {adminTab === 'overview' && (
            <AdminOverviewTab courses={courses} onNavigateTab={(tab) => setAdminTab(tab)} />
          )}
          {adminTab === 'combos' && <AdminCombosTab courses={courses} />}
          {adminTab === 'english' && <EnglishModules><AdminEnglishTab /></EnglishModules>}
          {adminTab === 'orders' && (
            <AdminOrdersTab courses={courses} prefillEmail={prefillGrantEmail} />
          )}
          {adminTab === 'users' && (
            <AdminUsersTab
              onQuickGrantEmail={(email) => {
                setPrefillGrantEmail(email);
                setAdminTab('orders');
              }}
            />
          )}
          {adminTab === 'reports' && <AdminReportsTab />}
          {adminTab === 'media' && <AdminMediaTab />}

          {adminTab === 'settings' && (
            <form
              onSubmit={handleSaveCommunity}
              className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    Cài Đặt Link Cộng Đồng & Trang Liên Hệ Mở Khóa
                  </h2>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Quản lý nhóm Zalo, Telegram ở trang chủ và Link Page/Messenger tự động nhắn tin khi học viên bấm Liên hệ mở khóa
                  </p>
                </div>
                {communitySaved && (
                  <span className="text-xs font-medium text-emerald-600 flex items-center gap-1 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                    <Check className="w-3.5 h-3.5" />
                    Đã lưu cấu hình!
                  </span>
                )}
              </div>

              <div className="space-y-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                    Link nhóm Zalo
                  </label>
                  <input
                    type="text"
                    value={zaloUrl}
                    onChange={(e) => setZaloUrl(e.target.value)}
                    placeholder="https://zalo.me/g/..."
                    className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg px-3 text-xs text-slate-900 focus:bg-white focus:border-blue-500 outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <Send className="w-3.5 h-3.5 text-sky-500" />
                    Link nhóm Telegram
                  </label>
                  <input
                    type="text"
                    value={telegramUrl}
                    onChange={(e) => setTelegramUrl(e.target.value)}
                    placeholder="https://t.me/..."
                    className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg px-3 text-xs text-slate-900 focus:bg-white focus:border-sky-500 outline-none"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />
                    Link Page / Messenger mở khóa
                  </label>
                  <input
                    type="text"
                    value={contactPageUrl}
                    onChange={(e) => setContactPageUrl(e.target.value)}
                    placeholder="https://m.me/tenpage hoặc https://facebook.com/tenpage"
                    className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg px-3 text-xs text-slate-900 focus:bg-white focus:border-indigo-500 outline-none"
                  />
                  <p className="text-[11px] text-slate-400">
                    Khi học viên bấm &quot;Liên hệ mở khóa&quot;, hệ thống sẽ tự mở mục nhắn tin kèm sẵn tên khóa học và giá bán.
                  </p>
                </div>
              </div>

              <div className="flex justify-end pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={savingCommunity}
                  className="gap-1.5 text-xs font-semibold"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingCommunity ? 'Đang lưu...' : 'Lưu cài đặt'}
                </Button>
              </div>
            </form>
          )}

          {adminTab === 'courses' && (
            <div className="space-y-4">
              {/* Quản lý danh mục khóa học: Thêm nhanh & Xóa */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    Danh Mục Khóa Học ({managedCategories.length || existingCategories.length})
                  </span>
                  <form onSubmit={handleAddCategoryQuick} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newCategoryInput}
                      onChange={(e) => setNewCategoryInput(e.target.value)}
                      placeholder="Tên danh mục mới..."
                      className="h-8 bg-slate-50 border border-slate-200 rounded-lg px-2.5 text-xs outline-none focus:bg-white focus:border-blue-500 w-44"
                    />
                    <Button type="submit" variant="secondary" size="sm" className="h-8 text-xs gap-1">
                      <Plus className="w-3.5 h-3.5 text-blue-600" />
                      Thêm
                    </Button>
                  </form>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(managedCategories.length > 0
                    ? managedCategories
                    : existingCategories.map((name) => ({ name, count: 0 }))
                  ).map((cat) => (
                    <span
                      key={cat.name}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 font-medium"
                    >
                      <span>{cat.name}</span>
                      <span className="text-[10px] font-mono text-slate-400">({cat.count})</span>
                      {cat.name !== 'Khác' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(cat.name)}
                          title={`Xóa danh mục ${cat.name}`}
                          className="ml-0.5 text-slate-400 hover:text-rose-600 cursor-pointer transition-colors"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </div>

              {/* Tìm kiếm khóa học */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-sm font-bold text-slate-800">
                  Danh Sách Khóa Học ({courses.length})
                </h2>

                <div className="relative w-full sm:w-72">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={courseSearch}
                    onChange={(e) => setCourseSearch(e.target.value)}
                    placeholder="Tìm nhanh khóa học..."
                    className="w-full h-8 bg-white border border-slate-200 rounded-lg pl-8 pr-3 text-xs outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              {/* Course List Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-mono text-[10px]">
                      <tr>
                        <th className="py-3 px-4">Tên khóa học</th>
                        <th className="py-3 px-4">Danh mục</th>
                        <th className="py-3 px-4">Học phí</th>
                        <th className="py-3 px-4">Số bài</th>
                        <th className="py-3 px-4 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loading ? (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-slate-400">
                            Đang tải danh sách...
                          </td>
                        </tr>
                      ) : filteredAdminCourses.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-12 text-center text-slate-400">
                            Chưa có khóa học nào phù hợp.
                          </td>
                        </tr>
                      ) : (
                        paginatedAdminCourses.map((course) => (
                            <tr key={course.id} className="hover:bg-slate-50 transition-colors">
                              <td className="py-3 px-4">
                                <div className="font-semibold text-slate-900 line-clamp-1">
                                  {course.title}
                                </div>
                                <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                                  ID: {course.id.slice(0, 10)}...
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <span className="inline-block px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-blue-50 text-blue-700 border border-blue-200 font-semibold">
                                  {course.category}
                                </span>
                              </td>
                              <td className="py-3 px-4 font-semibold whitespace-nowrap">
                                {course.isFree ? (
                                  <span className="text-emerald-600">Miễn phí</span>
                                ) : (
                                  <span className="text-slate-900">{formatVnd(course.price)}</span>
                                )}
                              </td>
                              <td className="py-3 px-4 font-mono text-slate-600 whitespace-nowrap">
                                {course.totalLessons ?? 0} bài
                              </td>
                              <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  title="Sửa nhanh tên, giá & danh mục"
                                  onClick={() =>
                                    setEditingCourse({
                                      id: course.id,
                                      title: course.title,
                                      category: course.category,
                                      description: course.description || '',
                                      thumbnail: course.thumbnail || '',
                                      isFree: Boolean(course.isFree),
                                      price: String(course.price ?? 29000),
                                      originalPrice: course.originalPrice ? String(course.originalPrice) : '',
                                      structureJson: '',
                                      previewTitle: 'Video Học Thử',
                                      previewUrl: '',
                                    })
                                  }
                                  className="h-7 text-xs gap-1"
                                >
                                  <Settings className="w-3 h-3 text-slate-600" />
                                  Sửa giá/TT
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  title="Đồng bộ lại từ Google Drive"
                                  onClick={() => handleSyncDriveCourse(course.id)}
                                  className="h-7 text-xs gap-1"
                                >
                                  <RefreshCw className="w-3 h-3 text-slate-600" />
                                  Sync
                                </Button>
                                <Link href={`/admin/courses/${course.id}`}>
                                  <Button variant="secondary" size="sm" className="h-7 text-xs gap-1 font-semibold">
                                    <Edit className="w-3 h-3 text-blue-600" />
                                    Nội dung
                                  </Button>
                                </Link>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                                  onClick={() => handleDeleteCourse(course.id, course.title)}
                                >
                                  <Trash2 className="w-3 h-3" />
                                </Button>
                              </td>
                            </tr>
                          ))
                      )}
                    </tbody>
                  </table>
                </div>
                {adminTotalPages > 1 && (
                  <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500">
                      Trang <strong className="text-slate-900">{adminCoursePage}</strong> / {adminTotalPages} •{' '}
                      <strong className="text-slate-900">{filteredAdminCourses.length}</strong> khóa học
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={adminCoursePage <= 1}
                        onClick={() => setAdminCoursePage((p) => Math.max(1, p - 1))}
                        className="h-7 px-2.5 text-xs"
                      >
                        Trước
                      </Button>
                      {Array.from({ length: adminTotalPages }, (_, i) => i + 1)
                        .filter((p) => p === 1 || p === adminTotalPages || Math.abs(p - adminCoursePage) <= 2)
                        .map((p, idx, arr) => {
                          const prev = arr[idx - 1];
                          return (
                            <React.Fragment key={p}>
                              {prev && p - prev > 1 && <span className="px-1 text-slate-400">...</span>}
                              <button
                                type="button"
                                onClick={() => setAdminCoursePage(p)}
                                className={`h-7 min-w-7 px-2 rounded-md text-xs font-semibold cursor-pointer ${
                                  p === adminCoursePage
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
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
                        disabled={adminCoursePage >= adminTotalPages}
                        onClick={() => setAdminCoursePage((p) => Math.min(adminTotalPages, p + 1))}
                        className="h-7 px-2.5 text-xs"
                      >
                        Sau
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal Sửa Nhanh Thông Tin & Học Phí */}
      {editingCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl p-6 relative space-y-4">
            <button
              onClick={() => setEditingCourse(null)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <h3 className="text-base font-bold text-slate-900">Chỉnh Sửa Thông Tin & Học Phí</h3>
            <form onSubmit={handleSaveQuickEdit} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tên khóa học</label>
                <input
                  type="text"
                  required
                  value={editingCourse.title}
                  onChange={(e) => setEditingCourse({ ...editingCourse, title: e.target.value })}
                  className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg px-3"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Danh mục</label>
                  <select
                    value={editingCourse.category}
                    onChange={(e) => setEditingCourse({ ...editingCourse, category: e.target.value })}
                    className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg px-2.5"
                  >
                    {existingCategories.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Hình thức</label>
                  <select
                    value={editingCourse.isFree ? 'free' : 'paid'}
                    onChange={(e) =>
                      setEditingCourse({ ...editingCourse, isFree: e.target.value === 'free' })
                    }
                    className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg px-2.5"
                  >
                    <option value="free">Khóa học Free</option>
                    <option value="paid">Khóa học Có phí</option>
                  </select>
                </div>
              </div>
              {!editingCourse.isFree && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Giá bán (VNĐ)</label>
                    <input
                      type="number"
                      min={0}
                      value={editingCourse.price}
                      onChange={(e) => setEditingCourse({ ...editingCourse, price: e.target.value })}
                      className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg px-3"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Giá gốc</label>
                    <input
                      type="number"
                      min={0}
                      value={editingCourse.originalPrice}
                      onChange={(e) =>
                        setEditingCourse({ ...editingCourse, originalPrice: e.target.value })
                      }
                      className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg px-3"
                    />
                  </div>
                </div>
              )}
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Mô tả ngắn</label>
                <textarea
                  rows={2}
                  value={editingCourse.description}
                  onChange={(e) =>
                    setEditingCourse({ ...editingCourse, description: e.target.value })
                  }
                  className="w-full bg-slate-50 border border-slate-200 rounded-lg p-2.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Ảnh đại diện 16:9 (Upload lên VPS tự nén WebP hoặc dán link)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={editingCourse.thumbnail}
                    onChange={(e) =>
                      setEditingCourse({ ...editingCourse, thumbnail: e.target.value })
                    }
                    className="flex-1 h-9 bg-slate-50 border border-slate-200 rounded-lg px-3"
                  />
                  <label className="inline-flex items-center gap-1 px-3 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5 text-blue-600" />
                    <span>{uploadingThumb ? 'Đang nén...' : 'Upload'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      disabled={uploadingThumb}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        handleUploadThumbnail(file, (url) =>
                          setEditingCourse({ ...editingCourse, thumbnail: url })
                        );
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              {/* Sửa cấu trúc JSON khóa học */}
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-slate-800 font-semibold text-xs flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Cập nhật Cấu trúc JSON Khóa Học (tùy chọn)</span>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyPrompt}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-semibold cursor-pointer"
                    >
                      {copiedPrompt ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedPrompt ? 'Đã copy Prompt' : 'Copy Prompt AI'}
                    </button>
                    <button
                      type="button"
                      onClick={handleLoadCurrentJson}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11px] font-semibold cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Tải JSON hiện tại
                    </button>
                  </div>
                </div>

                <textarea
                  rows={6}
                  value={editingCourse.structureJson || ''}
                  onChange={(e) =>
                    setEditingCourse({ ...editingCourse, structureJson: e.target.value })
                  }
                  placeholder="Dán JSON cấu trúc mới vào đây nếu muốn thay thế toàn bộ cây bài học (để trống nếu giữ nguyên)..."
                  className={`w-full font-mono text-xs p-3 rounded-lg bg-slate-50 border transition-colors outline-none resize-y ${
                    editJsonAnalysis
                      ? editJsonAnalysis.valid
                        ? 'border-emerald-500 bg-emerald-50/30 text-emerald-900 focus:bg-white'
                        : 'border-amber-500 bg-amber-50/30 text-amber-900 focus:bg-white'
                      : 'border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-500'
                  }`}
                />

                {editJsonAnalysis ? (
                  editJsonAnalysis.valid ? (
                    <div className="flex items-center gap-2 text-[11px] text-emerald-700 font-mono font-medium">
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      <span>
                        JSON hợp lệ: Tự động nhận diện {editJsonAnalysis.chapters} chương,{' '}
                        {(editJsonAnalysis.folders || 0) > 0 ? `${editJsonAnalysis.folders} thư mục, ` : ''}
                        {editJsonAnalysis.lessons} bài học (sẽ thay thế cấu trúc cũ khi bấm Lưu)
                      </span>
                    </div>
                  ) : (
                    <div className="text-[11px] text-amber-600 font-mono font-medium">
                      {editJsonAnalysis.error}
                    </div>
                  )
                ) : (
                  <p className="text-[11px] text-slate-400">
                    * Để trống nếu chỉ sửa tên, giá, mô tả hoặc ảnh bìa. Bấm &quot;Tải JSON hiện tại&quot; để lấy cấu trúc đang có ra chỉnh sửa.
                  </p>
                )}
              </div>

              {/* Chỉ định 1 video học thử đưa lên đầu danh sách */}
              <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/80 space-y-2">
                <p className="text-xs font-semibold text-emerald-900">
                  Chỉ định 1 Video Học Thử (tự động đưa lên đầu danh sách)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={editingCourse.previewTitle || ''}
                    onChange={(e) =>
                      setEditingCourse({ ...editingCourse, previewTitle: e.target.value })
                    }
                    placeholder="Tên bài học thử (VD: Video Học Thử)"
                    className="h-9 bg-white border border-slate-200 rounded-lg px-3 text-xs"
                  />
                  <input
                    type="text"
                    value={editingCourse.previewUrl || ''}
                    onChange={(e) =>
                      setEditingCourse({ ...editingCourse, previewUrl: e.target.value })
                    }
                    placeholder="Dán link Drive / Video học thử (để trống nếu giữ nguyên)..."
                    className="h-9 bg-white border border-slate-200 rounded-lg px-3 text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="ghost" size="sm" onClick={() => setEditingCourse(null)}>
                  Hủy
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={savingQuickEdit}>
                  {savingQuickEdit ? 'Đang lưu...' : 'Lưu thay đổi'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Course Modal with AI Structure Import */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl shadow-2xl p-6 relative my-8">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 mb-5">
              <div>
                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Plus className="w-4 h-4 text-blue-600" />
                  Thêm Khóa Học Mới
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Điền thông tin và có thể dán cấu trúc JSON tự động tạo từ AI
                </p>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateCourse} className="space-y-5 text-xs">
              {/* Tên & Danh mục */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-slate-700 mb-1 font-semibold">Tên khóa học *</label>
                  <input
                    type="text"
                    required
                    autoFocus
                    value={newCourse.title}
                    onChange={(e) => setNewCourse({ ...newCourse, title: e.target.value })}
                    placeholder="Ví dụ: Lập trình Python từ cơ bản đến nâng cao"
                    className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg px-3 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 outline-none transition-all"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-slate-700 font-semibold">Danh mục *</label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomCategory(!isCustomCategory);
                        if (!isCustomCategory) {
                          setCustomCategoryName('');
                        }
                      }}
                      className="text-[11px] text-blue-600 hover:underline cursor-pointer font-medium"
                    >
                      {isCustomCategory ? '← Chọn danh mục có sẵn' : '+ Tạo danh mục mới'}
                    </button>
                  </div>

                  {isCustomCategory ? (
                    <input
                      type="text"
                      required
                      autoFocus
                      value={customCategoryName}
                      onChange={(e) => setCustomCategoryName(e.target.value)}
                      placeholder="Nhập tên danh mục mới (ví dụ: Marketing, AI...)"
                      className="w-full h-9 bg-slate-50 border border-blue-500 rounded-lg px-3 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:ring-1 focus:ring-blue-500 outline-none transition-all"
                    />
                  ) : (
                    <select
                      value={newCourse.category}
                      onChange={(e) => setNewCourse({ ...newCourse, category: e.target.value })}
                      className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg px-2.5 text-slate-900 focus:bg-white focus:border-blue-500 outline-none cursor-pointer transition-all"
                    >
                      {existingCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* Học phí khóa học */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <div>
                  <label className="block text-slate-700 mb-1 font-semibold">Giá bán (VNĐ)</label>
                  <input
                    type="number"
                    min={0}
                    value={newCourse.price}
                    onChange={(e) =>
                      setNewCourse({ ...newCourse, isFree: false, price: e.target.value })
                    }
                    placeholder="29000"
                    className="w-full h-9 bg-white border border-slate-200 rounded-lg px-3 text-slate-900"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1 font-semibold">Giá gốc (nếu giảm giá)</label>
                  <input
                    type="number"
                    min={0}
                    value={newCourse.originalPrice}
                    onChange={(e) => setNewCourse({ ...newCourse, originalPrice: e.target.value })}
                    placeholder="Vd: 199000"
                    className="w-full h-9 bg-white border border-slate-200 rounded-lg px-3 text-slate-900"
                  />
                </div>
              </div>

              {/* Mô tả ngắn & Thumbnail */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1 font-semibold">Mô tả ngắn</label>
                  <input
                    type="text"
                    value={newCourse.description}
                    onChange={(e) => setNewCourse({ ...newCourse, description: e.target.value })}
                    placeholder="Tóm tắt nội dung khóa học..."
                    className="w-full h-9 bg-slate-50 border border-slate-200 rounded-lg px-3"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1 font-semibold">
                    Ảnh đại diện 16:9 (Upload VPS tự nén WebP)
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newCourse.thumbnail}
                      onChange={(e) => setNewCourse({ ...newCourse, thumbnail: e.target.value })}
                      placeholder="/uploads/courses/... hoặc https://..."
                      className="flex-1 h-9 bg-slate-50 border border-slate-200 rounded-lg px-3"
                    />
                    <label className="inline-flex items-center gap-1 px-3 h-9 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer shrink-0">
                      <Upload className="w-3.5 h-3.5 text-blue-600" />
                      <span>{uploadingThumb ? 'Đang nén...' : 'Upload'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingThumb}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          handleUploadThumbnail(file, (url) =>
                            setNewCourse((prev) => ({ ...prev, thumbnail: url }))
                          );
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              </div>

              {/* Import tự động từ Thư mục Google Drive */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3.5 space-y-2.5">
                <div className="flex items-center gap-2 text-blue-900 font-semibold text-xs">
                  <HardDrive className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>Import Cấu Trúc Khóa Học Từ Thư Mục Google Drive</span>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={driveUrl}
                    onChange={(e) => setDriveUrl(e.target.value)}
                    placeholder="Dán link thư mục Google Drive (vd: https://drive.google.com/drive/folders/...)"
                    className="flex-1 h-9 bg-white border border-blue-200 rounded-lg px-3 text-xs"
                  />
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    onClick={handleScanDrive}
                    disabled={driveScanning || !driveUrl.trim()}
                    className="h-9 px-3 shrink-0"
                  >
                    {driveScanning ? 'Đang quét...' : 'Quét Drive'}
                  </Button>
                </div>
                {driveScanError && (
                  <p className="text-[11px] text-rose-600 font-medium">{driveScanError}</p>
                )}
                {driveScanInfo && (
                  <div className="p-2.5 rounded-lg bg-white border border-emerald-200 text-[11px] text-emerald-800 space-y-1">
                    <p className="font-semibold">
                      Đã quét xong: {driveScanInfo.totalLessons} bài học
                      {driveScanInfo.totalDuration ? ` • Tổng thời lượng: ${driveScanInfo.totalDuration}` : ''}
                      {driveScanInfo.duplicatesSkipped > 0
                        ? ` • Bỏ qua ${driveScanInfo.duplicatesSkipped} trùng lặp`
                        : ''}
                    </p>
                    <p className="text-slate-500">
                      Bấm &quot;Tạo Khóa Học&quot; bên dưới để lưu toàn bộ cây bài học này.
                    </p>
                  </div>
                )}
              </div>

              {/* Box Mẫu Prompt AI */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-emerald-800 font-semibold text-xs">
                    <Bot className="w-4 h-4 shrink-0 text-emerald-600" />
                    <span>Mẫu Prompt AI Phân Tích Cấu Trúc Khóa Học</span>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyPrompt}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs transition-colors shrink-0 cursor-pointer shadow-xs"
                  >
                    {copiedPrompt ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Đã sao chép Prompt!
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Sao Chép Prompt AI
                      </>
                    )}
                  </button>
                </div>

                <div>
                  <button
                    type="button"
                    onClick={() => setShowPromptDetails(!showPromptDetails)}
                    className="inline-flex items-center gap-1 text-[11px] text-emerald-700 hover:text-emerald-900 transition-colors cursor-pointer font-medium"
                  >
                    {showPromptDetails ? (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" />
                        Thu gọn mẫu câu lệnh Prompt AI
                      </>
                    ) : (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" />
                        Xem nội dung mẫu câu lệnh Prompt AI
                      </>
                    )}
                  </button>

                  {showPromptDetails && (
                    <div className="mt-2.5 p-3 rounded-lg bg-white border border-emerald-200 text-slate-700 font-mono text-[11px] leading-relaxed max-h-48 overflow-y-auto select-all whitespace-pre-wrap shadow-xs">
                      {AI_PROMPT_TEMPLATE}
                    </div>
                  )}
                </div>
              </div>

              {/* Textarea Cấu trúc JSON */}
              <div className="space-y-1.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <label className="text-slate-800 font-semibold text-xs flex items-center gap-1.5">
                    <span>Cấu trúc JSON Khóa Học (Dán kết quả từ AI vào đây):</span>
                  </label>
                  <span className="text-[11px] font-mono text-emerald-700 flex items-center gap-1 font-medium">
                    <Sparkles className="w-3 h-3 text-emerald-600" />
                    Chứa tự động Chương, Thư mục & Bài học
                  </span>
                </div>

                <textarea
                  rows={6}
                  value={structureJson}
                  onChange={(e) => handleJsonChange(e.target.value)}
                  placeholder="Dán kết quả JSON do AI tạo vào đây..."
                  className={`w-full font-mono text-xs p-3 rounded-lg bg-slate-50 border transition-colors outline-none resize-y ${
                    jsonAnalysis
                      ? jsonAnalysis.valid
                        ? 'border-emerald-500 bg-emerald-50/30 text-emerald-900 focus:bg-white'
                        : 'border-amber-500 bg-amber-50/30 text-amber-900 focus:bg-white'
                      : 'border-slate-200 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-blue-500'
                  }`}
                />

                {/* Validation Status Indicator */}
                {jsonAnalysis && (
                  <div className="pt-0.5">
                    {jsonAnalysis.valid ? (
                      <div className="flex items-center gap-2 text-[11px] text-emerald-700 font-mono font-medium">
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>
                          JSON hợp lệ: Tự động nhận diện {jsonAnalysis.chapters} chương,{' '}
                          {(jsonAnalysis.folders || 0) > 0 ? `${jsonAnalysis.folders} thư mục, ` : ''}
                          {jsonAnalysis.lessons} bài học
                        </span>
                      </div>
                    ) : (
                      <div className="text-[11px] text-amber-600 font-mono font-medium">
                        {jsonAnalysis.error}
                      </div>
                    )}
                  </div>
                )}
                {!jsonAnalysis && (
                  <p className="text-[11px] text-slate-400">
                    * Nếu để trống, hệ thống sẽ tự động tạo 1 chương và 1 bài học mẫu để bạn chỉnh sửa sau.
                  </p>
                )}
              </div>

              {/* Chỉ định 1 video học thử đưa lên đầu danh sách */}
              <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200/80 space-y-2">
                <p className="text-xs font-semibold text-emerald-900">
                  Chỉ định 1 Video Học Thử (tự động đưa lên đầu danh sách)
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newCourse.previewTitle}
                    onChange={(e) => setNewCourse({ ...newCourse, previewTitle: e.target.value })}
                    placeholder="Tên bài học thử (VD: Video Học Thử)"
                    className="h-9 bg-white border border-slate-200 rounded-lg px-3 text-xs"
                  />
                  <input
                    type="text"
                    value={newCourse.previewUrl}
                    onChange={(e) => setNewCourse({ ...newCourse, previewUrl: e.target.value })}
                    placeholder="Dán link Drive / Video học thử (tùy chọn)..."
                    className="h-9 bg-white border border-slate-200 rounded-lg px-3 text-xs"
                  />
                </div>
              </div>

              {/* Buttons */}
              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAddModal(false)}
                >
                  Hủy
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={isSubmitting} className="shadow-xs">
                  {isSubmitting ? 'Đang khởi tạo...' : 'Tạo Khóa Học'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
