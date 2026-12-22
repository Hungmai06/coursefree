import { Router, Request, Response } from 'express';
import { prisma } from '../lib/prisma';
import { AuthedRequest, requireAuth, requireAdmin } from '../lib/authMiddleware';
import {
  extractDriveFolderId,
  scanDriveFolderRecursive,
  formatTotalSeconds,
  getDriveFolderName,
  ScannedDriveNode,
} from '../lib/drive';
import { detectFileType, extractDriveFileId } from '../lib/tree';
import { isDriveServiceAccountConfigured } from '../lib/driveShare';

const router = Router();

const syncRateLimits = new Map<string, number>();

// ==========================================
// GOOGLE DRIVE SCAN & SYNC
// ==========================================
router.post('/admin/drive/scan', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { driveUrl } = req.body || {};
    const folderId = extractDriveFolderId(String(driveUrl || ''));
    if (!folderId) {
      return res.status(400).json({ error: 'Link thư mục Google Drive không hợp lệ' });
    }

    const apiKey = (process.env.GOOGLE_DRIVE_API_KEY || '').trim();
    if (!apiKey && !isDriveServiceAccountConfigured()) {
      return res.status(400).json({
        error:
          'Chưa cấu hình GOOGLE_DRIVE_API_KEY hoặc Google Service Account (google-service-account.json) trong Backend.',
      });
    }

    const [result, folderName] = await Promise.all([
      scanDriveFolderRecursive(folderId, apiKey),
      getDriveFolderName(folderId, apiKey),
    ]);
    const totalDuration = formatTotalSeconds(result.totalDurationSeconds);

    return res.json({
      folderId,
      folderName,
      tree: result.tree,
      totalLessons: result.totalLessons,
      totalDuration,
      duplicatesSkipped: result.duplicatesSkipped,
    });
  } catch (err: any) {
    console.error('Drive scan error:', err);
    return res.status(500).json({
      error: err?.message || 'Không thể quét thư mục Google Drive. Kiểm tra quyền chia sẻ công khai và API Key.',
    });
  }
});

router.post('/admin/drive/sync/:courseId', requireAdmin, async (req: Request, res: Response) => {
  try {
    const courseId = String(req.params.courseId);
    const lastSync = syncRateLimits.get(courseId) || 0;
    if (Date.now() - lastSync < 15_000) {
      return res.status(429).json({ error: 'Vui lòng đợi 15 giây giữa các lần đồng bộ' });
    }
    syncRateLimits.set(courseId, Date.now());

    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: { nodes: true },
    });
    if (!course) return res.status(404).json({ error: 'Khóa học không tồn tại' });

    const driveUrl = req.body?.driveUrl || course.driveFolderId;
    const folderId = extractDriveFolderId(String(driveUrl || ''));
    if (!folderId) {
      return res.status(400).json({ error: 'Khóa học chưa gắn Drive Folder ID hợp lệ' });
    }

    const apiKey = (process.env.GOOGLE_DRIVE_API_KEY || '').trim();
    if (!apiKey && !isDriveServiceAccountConfigured()) {
      return res.status(400).json({
        error: 'Chưa cấu hình GOOGLE_DRIVE_API_KEY hoặc Google Service Account trong Backend',
      });
    }

    const scanned = await scanDriveFolderRecursive(folderId, apiKey);

    // Map các node cũ theo driveFileId để giữ nguyên ID & tiến độ học tập
    const existingByDriveId = new Map<string, any>();
    for (const n of course.nodes) {
      if (n.driveFileId) {
        existingByDriveId.set(n.driveFileId, n);
      }
    }

    const incomingDriveIds = new Set<string>();
    let addedCount = 0;
    let updatedCount = 0;
    let removedCount = 0;

    // Duyệt và đồng bộ đệ quy (tạo/cập nhật giữ nguyên id)
    const upsertNodes: any[] = [];
    const collect = (nodes: ScannedDriveNode[], parentId: string | null) => {
      nodes.forEach((item, idx) => {
        incomingDriveIds.add(item.driveFileId);
        const existing = existingByDriveId.get(item.driveFileId);
        const id = existing
          ? existing.id
          : `node_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

        if (existing) {
          if (existing.title !== item.title || existing.parentId !== parentId) {
            updatedCount++;
          }
        } else {
          addedCount++;
        }

        upsertNodes.push({
          id,
          courseId,
          parentId,
          type: item.type,
          title: item.title,
          url: item.url,
          driveFileId: item.driveFileId,
          fileType: item.fileType,
          mimeType: item.mimeType,
          fileSize: item.fileSize,
          duration: item.duration,
          isFreePreview: existing ? existing.isFreePreview : false,
          isHidden: false,
          position: idx + 1,
        });

        if (item.children && item.children.length > 0) {
          collect(item.children, id);
        }
      });
    };

    collect(scanned.tree, null);

    // Những node có driveFileId không còn trên Drive -> ẩn đi chứ không xóa dữ liệu học tập
    const missingNodes = course.nodes.filter(
      (n) => n.driveFileId && !incomingDriveIds.has(n.driveFileId) && !n.isHidden
    );
    removedCount = missingNodes.length;

    await prisma.$transaction(async (tx) => {
      for (const node of upsertNodes) {
        await tx.courseNode.upsert({
          where: { id: node.id },
          update: {
            parentId: node.parentId,
            type: node.type,
            title: node.title,
            url: node.url,
            driveFileId: node.driveFileId,
            fileType: node.fileType,
            mimeType: node.mimeType,
            fileSize: node.fileSize,
            duration: node.duration,
            isHidden: false,
            position: node.position,
          },
          create: node,
        });
      }

      for (const m of missingNodes) {
        await tx.courseNode.update({
          where: { id: m.id },
          data: { isHidden: true },
        });
      }

      const totalDuration = formatTotalSeconds(scanned.totalDurationSeconds);
      await tx.course.update({
        where: { id: courseId },
        data: {
          driveFolderId: folderId,
          lastSyncedAt: new Date(),
          ...(totalDuration ? { duration: totalDuration } : {}),
        },
      });

      await tx.driveSyncLog.create({
        data: {
          courseId,
          status: 'success',
          addedCount,
          updatedCount,
          removedCount,
          summary: `Thêm ${addedCount}, cập nhật ${updatedCount}, ẩn ${removedCount} file không còn trên Drive.`,
        },
      });
    });

    return res.json({
      success: true,
      addedCount,
      updatedCount,
      removedCount,
      totalLessons: scanned.totalLessons,
    });
  } catch (err: any) {
    console.error('Drive sync error:', err);
    return res.status(500).json({ error: err?.message || 'Đồng bộ Drive thất bại' });
  }
});

router.get('/admin/drive/logs', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const logs = await prisma.driveSyncLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { course: { select: { id: true, title: true } } },
    });
    return res.json(logs);
  } catch {
    return res.status(500).json({ error: 'Failed to fetch sync logs' });
  }
});

// ==========================================
// LESSON REPORTS (BÁO LỖI BÀI HỌC)
// ==========================================
router.post('/reports', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const { courseId, lessonId, reason, description } = req.body || {};
    if (!courseId || !lessonId || !reason) {
      return res.status(400).json({ error: 'Thiếu thông tin báo lỗi' });
    }

    const report = await prisma.lessonReport.create({
      data: {
        userId: req.authUser!.id,
        courseId: String(courseId),
        lessonId: String(lessonId),
        reason: String(reason),
        description: description ? String(description).slice(0, 1000) : null,
        status: 'open',
      },
    });

    return res.status(201).json({ success: true, report });
  } catch (err) {
    console.error('Create report error:', err);
    return res.status(500).json({ error: 'Không thể gửi báo lỗi' });
  }
});

router.get('/admin/reports', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const reports = await prisma.lessonReport.findMany({
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 100,
      include: {
        user: { select: { email: true, name: true } },
        course: { select: { id: true, title: true } },
        lesson: { select: { id: true, title: true, url: true, fileType: true } },
      },
    });
    return res.json(reports);
  } catch {
    return res.status(500).json({ error: 'Failed to load reports' });
  }
});

router.patch('/admin/reports/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const reportId = String(req.params.id);
    const { status, newLessonUrl } = req.body || {};

    const report = await prisma.lessonReport.findUnique({ where: { id: reportId } });
    if (!report) return res.status(404).json({ error: 'Báo lỗi không tồn tại' });

    // Nếu admin nhập nguồn video/link mới -> cập nhật thẳng vào lessonId (giữ nguyên ID & tiến độ học viên)
    if (typeof newLessonUrl === 'string' && newLessonUrl.trim()) {
      const cleanUrl = newLessonUrl.trim();
      const lesson = await prisma.courseNode.findUnique({ where: { id: report.lessonId } });
      if (lesson) {
        await prisma.courseNode.update({
          where: { id: lesson.id },
          data: {
            url: cleanUrl,
            driveFileId: extractDriveFileId(cleanUrl),
            fileType: detectFileType(lesson.title, lesson.mimeType, cleanUrl),
          },
        });
      }
    }

    const updated = await prisma.lessonReport.update({
      where: { id: reportId },
      data: {
        status: status === 'open' ? 'open' : 'resolved',
        resolvedAt: status === 'open' ? null : new Date(),
      },
    });

    return res.json({ success: true, report: updated });
  } catch (err) {
    console.error('Update report error:', err);
    return res.status(500).json({ error: 'Không thể cập nhật báo lỗi' });
  }
});

export default router;
