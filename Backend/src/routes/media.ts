import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import AdmZip from 'adm-zip';
import { prisma } from '../lib/prisma';
import { requireAdmin } from '../lib/authMiddleware';
import {
  UPLOADS_ROOT,
  ensureUploadDirs,
  processAndSaveImage,
  getStorageStats,
} from '../lib/storage';

const router = Router();

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/avif',
]);

const uploadImageMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // Tối đa 10MB đầu vào
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIMES.has(file.mimetype.toLowerCase())) {
      cb(new Error('Chỉ chấp nhận file ảnh (JPG, PNG, WebP, GIF, AVIF)'));
      return;
    }
    cb(null, true);
  },
});

const uploadZipMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 200 * 1024 * 1024, // Tối đa 200MB file backup zip
    files: 1,
  },
});

// 1. POST /api/admin/upload-image (Upload -> chuyển WebP tối ưu -> trả đường dẫn tương đối)
router.post('/admin/upload-image', requireAdmin, (req: Request, res: Response) => {
  uploadImageMiddleware.single('image')(req, res, async (err: any) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'File upload không hợp lệ' });
    }
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: 'Vui lòng chọn file ảnh để tải lên' });
    }

    try {
      const result = await processAndSaveImage(req.file.buffer, 'courses');
      return res.json({
        success: true,
        url: result.relativeUrl,
        sizeBytes: result.sizeBytes,
        width: result.width,
        height: result.height,
      });
    } catch (e: any) {
      console.error('Process image error:', e);
      return res.status(400).json({ error: e?.message || 'Không thể xử lý hình ảnh' });
    }
  });
});

// 2. GET /api/admin/media/stats (Thống kê dung lượng ảnh, ổ cứng & số ảnh Cloudinary)
router.get('/admin/media/stats', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const disk = getStorageStats();
    const [courses, combos] = await Promise.all([
      prisma.course.findMany({ select: { thumbnail: true } }),
      prisma.combo.findMany({ select: { thumbnail: true } }),
    ]);

    const allThumbs = [...courses, ...combos].map((x) => x.thumbnail || '');
    const cloudinaryCount = allThumbs.filter((u) => u.includes('res.cloudinary.com')).length;
    const localCount = allThumbs.filter((u) => u.startsWith('/uploads/')).length;
    const externalCount = allThumbs.filter(
      (u) => u.startsWith('http') && !u.includes('res.cloudinary.com')
    ).length;

    return res.json({
      ...disk,
      cloudinaryCount,
      localCount,
      externalCount,
    });
  } catch (err) {
    console.error('Media stats error:', err);
    return res.status(500).json({ error: 'Không thể lấy thống kê lưu trữ' });
  }
});

// 3. GET /api/admin/media/export (Export toàn bộ thư mục /uploads ra file .zip)
router.get('/admin/media/export', requireAdmin, (_req: Request, res: Response) => {
  try {
    ensureUploadDirs();
    const zip = new AdmZip();
    if (fs.existsSync(UPLOADS_ROOT)) {
      zip.addLocalFolder(UPLOADS_ROOT);
    }
    const zipBuffer = zip.toBuffer();
    const dateStr = new Date().toISOString().slice(0, 10);

    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="coursefree-uploads-${dateStr}.zip"`
    );
    return res.send(zipBuffer);
  } catch (err) {
    console.error('Export media error:', err);
    return res.status(500).json({ error: 'Không thể xuất file backup hình ảnh' });
  }
});

// 4. POST /api/admin/media/import (Import lại file .zip hình ảnh khi chuyển VPS)
router.post('/admin/media/import', requireAdmin, (req: Request, res: Response) => {
  uploadZipMiddleware.single('archive')(req, res, async (err: any) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'File backup không hợp lệ' });
    }
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: 'Vui lòng chọn file .zip để khôi phục' });
    }

    try {
      ensureUploadDirs();
      const zip = new AdmZip(req.file.buffer);
      const entries = zip.getEntries();
      let importedCount = 0;

      for (const entry of entries) {
        if (entry.isDirectory) continue;
        const cleanName = entry.entryName.replace(/\\/g, '/').replace(/^\/+/, '');
        // Chống Path Traversal & chỉ cho phép file ảnh hợp lệ
        if (cleanName.includes('..')) continue;
        if (!/\.(webp|jpe?g|png|gif)$/i.test(cleanName)) continue;

        const targetPath = path.resolve(UPLOADS_ROOT, cleanName);
        if (!targetPath.startsWith(UPLOADS_ROOT)) continue;

        const parentDir = path.dirname(targetPath);
        if (!fs.existsSync(parentDir)) {
          fs.mkdirSync(parentDir, { recursive: true });
        }
        fs.writeFileSync(targetPath, entry.getData());
        importedCount++;
      }

      return res.json({
        success: true,
        importedCount,
        message: `Đã khôi phục thành công ${importedCount} tệp hình ảnh.`,
      });
    } catch (e) {
      console.error('Import media error:', e);
      return res.status(500).json({ error: 'Không thể giải nén file backup' });
    }
  });
});

// 5. POST /api/admin/media/migrate-cloudinary
// Kéo ảnh Cloudinary (hoặc ảnh ngoài) về VPS -> nén WebP -> xác minh file tồn tại -> mới cập nhật DB
router.post('/admin/media/migrate-cloudinary', requireAdmin, async (req: Request, res: Response) => {
  try {
    const includeAllExternal = Boolean(req.body?.includeAllExternal);

    const [courses, combos] = await Promise.all([
      prisma.course.findMany({ select: { id: true, title: true, thumbnail: true } }),
      prisma.combo.findMany({ select: { id: true, title: true, thumbnail: true } }),
    ]);

    const shouldMigrate = (url?: string | null) => {
      if (!url) return false;
      if (url.startsWith('/uploads/')) return false;
      if (url.includes('res.cloudinary.com')) return true;
      return includeAllExternal && url.startsWith('http');
    };

    const targets = [
      ...courses.filter((c) => shouldMigrate(c.thumbnail)).map((c) => ({ kind: 'course' as const, ...c })),
      ...combos.filter((c) => shouldMigrate(c.thumbnail)).map((c) => ({ kind: 'combo' as const, ...c })),
    ];

    let migratedCount = 0;
    let failedCount = 0;
    const details: { title: string; status: 'migrated' | 'failed'; url?: string; error?: string }[] = [];

    for (const item of targets) {
      try {
        const resp = await fetch(item.thumbnail);
        if (!resp.ok) {
          throw new Error(`HTTP ${resp.status}`);
        }
        const arrayBuf = await resp.arrayBuffer();
        const buf = Buffer.from(arrayBuf);
        const saved = await processAndSaveImage(buf, 'courses');

        // Xác minh file đã tồn tại & dung lượng > 0 trước khi cập nhật DB
        if (!fs.existsSync(saved.filePath) || fs.statSync(saved.filePath).size <= 0) {
          throw new Error('Xác minh file trên ổ đĩa thất bại');
        }

        if (item.kind === 'course') {
          await prisma.course.update({
            where: { id: item.id },
            data: { thumbnail: saved.relativeUrl },
          });
        } else {
          await prisma.combo.update({
            where: { id: item.id },
            data: { thumbnail: saved.relativeUrl },
          });
        }

        migratedCount++;
        details.push({ title: item.title, status: 'migrated', url: saved.relativeUrl });
      } catch (err: any) {
        failedCount++;
        details.push({
          title: item.title,
          status: 'failed',
          error: err?.message || 'Lỗi tải/xử lý ảnh',
        });
      }
    }

    return res.json({
      success: true,
      totalFound: targets.length,
      migratedCount,
      failedCount,
      details,
    });
  } catch (err) {
    console.error('Migrate cloudinary error:', err);
    return res.status(500).json({ error: 'Lỗi khi chuyển đổi ảnh về VPS' });
  }
});

export default router;
