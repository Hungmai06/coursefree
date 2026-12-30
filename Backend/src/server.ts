import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { OAuth2Client } from 'google-auth-library';
import { prepareDatabase, prisma } from './lib/prisma';
import { buildHierarchyTree, flattenHierarchy } from './lib/tree';
import {
  ADMIN_EMAIL,
  AuthedRequest,
  attachAuthUser,
  requireAuth,
  requireAdmin,
  signSession,
  checkCourseAccess,
} from './lib/authMiddleware';
import commerceRouter from './routes/commerce';
import driveAndReportsRouter from './routes/driveAndReports';
import mediaRouter from './routes/media';
import grammarRouter from './routes/grammar';
import englishRouter from './routes/english';
import { UPLOADS_ROOT, safeDeleteLocalImageIfUnused } from './lib/storage';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const GOOGLE_CLIENT_ID = (process.env.GOOGLE_CLIENT_ID || '').trim();
const googleAuthClient = new OAuth2Client(GOOGLE_CLIENT_ID);
const FRONTEND_ORIGINS = (process.env.FRONTEND_ORIGIN || 'http://localhost:3000')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

// Gắn user (nếu có token hợp lệ) cho mọi request
app.use(attachAuthUser);

// Giới hạn tần suất đăng nhập đơn giản (chống brute force / spam)
const loginAttempts = new Map<string, { count: number; reset: number }>();
function loginRateLimit(req: Request, res: Response, next: NextFunction) {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const rec = loginAttempts.get(key);
  if (!rec || rec.reset < now) {
    loginAttempts.set(key, { count: 1, reset: now + 60_000 });
    return next();
  }
  rec.count++;
  if (rec.count > 20) return res.status(429).json({ error: 'Thử lại sau ít phút' });
  next();
}

// Header bảo mật
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
  next();
});

app.use(cors({
  origin: FRONTEND_ORIGINS,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));
app.use(express.json({ limit: '2mb' }));

// Health Check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

// Google Login: CHỈ chấp nhận ID Token do Google ký, xác thực chữ ký + audience (Client ID)
app.post('/api/auth/google', loginRateLimit, async (req: Request, res: Response) => {
  try {
    const { credential } = req.body || {};
    if (!GOOGLE_CLIENT_ID) {
      return res.status(503).json({ error: 'Server chưa cấu hình GOOGLE_CLIENT_ID' });
    }
    if (!credential || typeof credential !== 'string') {
      return res.status(400).json({ error: 'Thiếu Google credential' });
    }

    let payload;
    try {
      const ticket = await googleAuthClient.verifyIdToken({ idToken: credential, audience: GOOGLE_CLIENT_ID });
      payload = ticket.getPayload();
    } catch {
      return res.status(401).json({ error: 'Google token không hợp lệ' });
    }

    if (!payload || !payload.email || payload.email_verified !== true) {
      return res.status(401).json({ error: 'Email Google chưa được xác minh' });
    }

    const email = payload.email.trim().toLowerCase();
    const role = email === ADMIN_EMAIL ? 'admin' : 'user';

    let user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      user = await prisma.user.create({
        data: { email, name: payload.name || email.split('@')[0], image: payload.picture || null, role },
      });
    } else {
      const data: any = {};
      if (user.role !== role) data.role = role;
      if (payload.picture && user.image !== payload.picture) data.image = payload.picture;
      if (payload.name && user.name !== payload.name) data.name = payload.name;
      if (Object.keys(data).length) user = await prisma.user.update({ where: { id: user.id }, data });
    }

    return res.json({
      success: true,
      token: signSession(user.id),
      user: { id: user.id, email: user.email, name: user.name, image: user.image, role },
    });
  } catch (error: any) {
    console.error('Google Auth error:', error);
    return res.status(500).json({ error: 'Đăng nhập Google thất bại' });
  }
});

// GET /api/auth/me - xác thực lại phiên đăng nhập
app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({ user: req.authUser });
});

// Helper đọc/ghi cấu hình nhóm cộng đồng (lưu vào Backend/community-settings.json)
const LEGACY_SETTINGS_FILE = path.resolve(__dirname, '../community-settings.json');
const SETTINGS_FILE = path.resolve(__dirname, '../prisma/community-settings.json');

function getCommunitySettings() {
  try {
    const fileToRead = fs.existsSync(SETTINGS_FILE)
      ? SETTINGS_FILE
      : fs.existsSync(LEGACY_SETTINGS_FILE)
      ? LEGACY_SETTINGS_FILE
      : null;

    if (fileToRead) {
      const raw = fs.readFileSync(fileToRead, 'utf-8');
      const parsed = JSON.parse(raw);
      return {
        zaloUrl: typeof parsed.zaloUrl === 'string' ? parsed.zaloUrl : 'https://zalo.me/g/coursefree',
        telegramUrl: typeof parsed.telegramUrl === 'string' ? parsed.telegramUrl : 'https://t.me/coursefree',
        contactPageUrl: typeof parsed.contactPageUrl === 'string' ? parsed.contactPageUrl : '',
        communityTitle: parsed.communityTitle || 'Nhóm Cộng Đồng Share Khóa Học',
      };
    }
  } catch (e) {}
  return {
    zaloUrl: 'https://zalo.me/g/coursefree',
    telegramUrl: 'https://t.me/coursefree',
    contactPageUrl: '',
    communityTitle: 'Nhóm Cộng Đồng Share Khóa Học',
  };
}

// GET /api/config/community
app.get('/api/config/community', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.json(getCommunitySettings());
});

// PUT /api/config/community (Admin cập nhật link nhóm Zalo, Telegram & Link Page liên hệ)
app.put('/api/config/community', requireAdmin, (req: Request, res: Response) => {
  try {
    const { zaloUrl, telegramUrl, contactPageUrl, communityTitle } = req.body;
    const current = getCommunitySettings();

    const updated = {
      zaloUrl: typeof zaloUrl === 'string' ? zaloUrl.trim() : current.zaloUrl,
      telegramUrl: typeof telegramUrl === 'string' ? telegramUrl.trim() : current.telegramUrl,
      contactPageUrl:
        typeof contactPageUrl === 'string' ? contactPageUrl.trim() : current.contactPageUrl,
      communityTitle:
        typeof communityTitle === 'string' && communityTitle.trim()
          ? communityTitle.trim()
          : current.communityTitle,
    };

    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(updated, null, 2), 'utf-8');
    return res.json({ success: true, ...updated });
  } catch (error: any) {
    console.error('Save community settings error:', error);
    return res.status(500).json({ error: 'Không thể lưu cấu hình cộng đồng' });
  }
});

// GET /api/stats (Thống kê thực tế từ DB: số người đăng ký & số người đang học)
app.get('/api/stats', async (req: Request, res: Response) => {
  try {
    const [totalUsers, learnersGroup, totalCourses, totalLessons] = await Promise.all([
      prisma.user.count(),
      prisma.lessonProgress.groupBy({ by: ['userId'] }),
      prisma.course.count(),
      prisma.courseNode.count({ where: { type: 'lesson' } }),
    ]);

    const community = getCommunitySettings();

    return res.json({
      totalUsers,
      activeLearners: learnersGroup.length,
      totalCourses,
      totalLessons,
      zaloUrl: community.zaloUrl,
      telegramUrl: community.telegramUrl,
      contactPageUrl: community.contactPageUrl,
      communityTitle: community.communityTitle,
    });
  } catch (error: any) {
    console.error('Stats error:', error);
    return res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

// Phục vụ ảnh tĩnh tối ưu kèm Browser Cache 1 năm
app.use(
  '/uploads',
  express.static(UPLOADS_ROOT, {
    maxAge: '365d',
    immutable: true,
    setHeaders: (res) => {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    },
  })
);

app.use('/api', commerceRouter);
app.use('/api', driveAndReportsRouter);
app.use('/api', mediaRouter);
app.use('/api', englishRouter);
app.use('/api/grammar', grammarRouter);

const STANDARD_CATEGORIES = [
  'Kế toán',
  'Marketing',
  'Kinh doanh',
  'Lập trình',
  'AI',
  'Ngoại ngữ',
  'Thiết kế',
  'Tin học văn phòng',
  'Khác',
];

const CATEGORIES_FILE = path.resolve(__dirname, '../prisma/categories.json');

function getStoredCategories(): string[] {
  try {
    if (fs.existsSync(CATEGORIES_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(CATEGORIES_FILE, 'utf-8'));
      if (Array.isArray(parsed) && parsed.length > 0) {
        const cleaned = Array.from(
          new Set(parsed.map((x) => String(x || '').trim()).filter((x) => x && x !== 'Tất cả'))
        );
        if (!cleaned.includes('Khác')) cleaned.push('Khác');
        return cleaned;
      }
    }
  } catch {}
  return [...STANDARD_CATEGORIES];
}

function saveStoredCategories(list: string[]) {
  const cleaned = Array.from(
    new Set(list.map((x) => String(x || '').trim()).filter((x) => x && x !== 'Tất cả'))
  );
  if (!cleaned.includes('Khác')) cleaned.push('Khác');
  fs.writeFileSync(CATEGORIES_FILE, JSON.stringify(cleaned, null, 2), 'utf-8');
  return cleaned;
}

function ensureCategoryExists(catName: string) {
  const trimmed = String(catName || '').trim();
  if (!trimmed || trimmed === 'Tất cả') return;
  const current = getStoredCategories();
  if (!current.includes(trimmed)) {
    saveStoredCategories([...current, trimmed]);
  }
}

// Danh sách danh mục cho toàn bộ khóa học
app.get('/api/categories', async (req: Request, res: Response) => {
  try {
    res.setHeader('Cache-Control', 'no-store');
    const mode = typeof req.query.mode === 'string' ? req.query.mode : 'all';
    const isFreeFilter = mode === 'paid' ? false : mode === 'free' ? true : undefined;

    const courses = await prisma.course.findMany({
      where: isFreeFilter !== undefined ? { isFree: isFreeFilter } : {},
      select: { category: true },
    });

    const stored = getStoredCategories();
    const counts = new Map<string, number>();
    for (const cat of stored) counts.set(cat, 0);
    for (const c of courses) {
      counts.set(c.category, (counts.get(c.category) || 0) + 1);
    }

    const list = [
      { name: 'Tất cả', count: courses.length },
      ...Array.from(counts.entries()).map(([name, count]) => ({ name, count })),
    ];
    return res.json(list);
  } catch (error: any) {
    return res.status(500).json({ error: 'Không thể tải danh sách danh mục' });
  }
});

// POST /api/categories (Admin tạo danh mục mới)
app.post('/api/categories', requireAdmin, (req: Request, res: Response) => {
  try {
    const name = String(req.body?.name || '').trim();
    if (!name || name === 'Tất cả') {
      return res.status(400).json({ error: 'Tên danh mục không hợp lệ' });
    }
    const current = getStoredCategories();
    if (current.some((c) => c.toLowerCase() === name.toLowerCase())) {
      return res.status(400).json({ error: 'Danh mục này đã tồn tại' });
    }
    const updated = saveStoredCategories([...current, name]);
    return res.status(201).json({ success: true, categories: updated });
  } catch {
    return res.status(500).json({ error: 'Không thể tạo danh mục mới' });
  }
});

// DELETE /api/categories/:name (Admin xóa danh mục, chuyển khóa học sang "Khác")
app.delete('/api/categories/:name', requireAdmin, async (req: Request, res: Response) => {
  try {
    const name = decodeURIComponent(String(req.params.name || '')).trim();
    if (!name || name === 'Tất cả' || name === 'Khác') {
      return res.status(400).json({ error: 'Không thể xóa danh mục mặc định này' });
    }

    const current = getStoredCategories();
    const updated = saveStoredCategories(current.filter((c) => c !== name));

    const moved = await prisma.course.updateMany({
      where: { category: name },
      data: { category: 'Khác' },
    });

    return res.json({
      success: true,
      categories: updated,
      movedCoursesCount: moved.count,
    });
  } catch (err) {
    console.error('Delete category error:', err);
    return res.status(500).json({ error: 'Không thể xóa danh mục' });
  }
});

// GET /api/courses (Hỗ trợ mode=free|paid|all, category, search, page, limit)
app.get('/api/courses', async (req: AuthedRequest, res: Response) => {
  try {
    const mode = typeof req.query.mode === 'string' ? req.query.mode : 'all';
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const page = Math.max(1, Number(req.query.page) || 1);
    const paginated = req.query.paginated === '1' || req.query.paginated === 'true';
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || (paginated ? 12 : 200)));
    const userId = req.authUser?.id;
    const isAdmin = req.authUser?.role === 'admin';

    const where: any = {};
    if (mode === 'free') where.isFree = true;
    else if (mode === 'paid') where.isFree = false;

    if (category && category !== 'Tất cả' && category !== 'all') {
      where.category = { equals: category };
    }
    if (search) {
      where.OR = [
        { title: { contains: search } },
        { description: { contains: search } },
        { instructor: { contains: search } },
      ];
    }

    const [courses, totalCount, enrollments] = await Promise.all([
      prisma.course.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          nodes: {
            where: { isHidden: false },
            select: {
              id: true,
              type: true,
              duration: true,
              position: true,
              progress: {
                where: { userId: userId || '__none__' },
                select: { completed: true },
              },
            },
          },
        },
      }),
      paginated ? prisma.course.count({ where }) : Promise.resolve(0),
      userId
        ? prisma.enrollment.findMany({
            where: { userId },
            select: { courseId: true, expiresAt: true },
          })
        : Promise.resolve([]),
    ]);

    const ownedIds = new Set<string>();
    for (const enr of enrollments) {
      if (!enr.expiresAt || enr.expiresAt.getTime() > Date.now()) {
        ownedIds.add(enr.courseId);
      }
    }

    const formatted = courses.map((course: any) => {
      const chapters = (course.nodes || []).filter((n: any) => n.type === 'chapter');
      const lessons = (course.nodes || []).filter((n: any) => n.type === 'lesson');
      const completed = lessons.filter(
        (l: any) => l.progress && l.progress.length > 0 && l.progress[0].completed
      );

      const firstLesson = lessons.sort((a: any, b: any) => a.position - b.position)[0];
      const progressPercent =
        lessons.length > 0 ? Math.round((completed.length / lessons.length) * 100) : 0;

      const isOwned = isAdmin || course.isFree || ownedIds.has(course.id);

      return {
        id: course.id,
        title: course.title,
        description: course.description,
        thumbnail: course.thumbnail,
        category: course.category,
        instructor: course.instructor,
        level: course.level,
        duration: course.duration,
        isFree: Boolean(course.isFree),
        price: Number(course.price || 0),
        originalPrice: course.originalPrice ?? null,
        isOwned,
        totalChapters: chapters.length,
        totalLessons: lessons.length,
        completedLessons: completed.length,
        progressPercentage: progressPercent,
        firstLessonId: firstLesson?.id || null,
        createdAt: course.createdAt,
        updatedAt: course.updatedAt,
      };
    });

    if (paginated) {
      return res.json({
        items: formatted,
        total: totalCount,
        page,
        limit,
        totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      });
    }

    return res.json(formatted);
  } catch (error: any) {
    console.error('Fetch courses error:', error);
    return res.status(500).json({ error: 'Failed to load courses' });
  }
});

// GET /api/user/history?userId=... (Lấy nhật ký học tập gần nhất của học viên)
app.get('/api/user/history', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.authUser!.id;

    const recentProgress = await prisma.lessonProgress.findMany({
      where: { userId },
      orderBy: { updatedAt: 'desc' },
      take: 10,
      include: {
        lesson: {
          include: {
            course: true,
          },
        },
      },
    });

    const history = recentProgress.map((p) => ({
      lessonId: p.lessonId,
      lessonTitle: p.lesson.title,
      courseId: p.lesson.courseId,
      courseTitle: p.lesson.course.title,
      courseCategory: p.lesson.course.category,
      completed: p.completed,
      lastPosition: p.lastPosition,
      updatedAt: p.updatedAt,
    }));

    const lastLesson = history.length > 0 ? history[0] : null;

    return res.json({
      history,
      lastLesson,
    });
  } catch (error: any) {
    console.error('Fetch user history error:', error);
    return res.status(500).json({ error: 'Failed to fetch learning history' });
  }
});

// GET /api/courses/:id (Hỗ trợ lọc tiến độ học theo từng User cụ thể)
app.get('/api/courses/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const courseId = String(req.params.id);
    const userId = req.authUser?.id;

    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        nodes: {
          include: {
            progress: { where: { userId: userId || '__none__' } },
          },
        },
      },
    });

    if (!course) {
      return res.status(404).json({ error: 'Khóa học không tồn tại' });
    }

    const hasAccess = await checkCourseAccess(userId, req.authUser?.role, course);
    const isAdmin = req.authUser?.role === 'admin';
    const tree = buildHierarchyTree(course.nodes, hasAccess, isAdmin);
    const visibleNodes = (course.nodes || []).filter((n: any) => isAdmin || !n.isHidden);
    const lessons = visibleNodes.filter((n: any) => n.type === 'lesson');
    const completed = lessons.filter((l: any) => (l.progress || []).some((p: any) => p.completed));

    // Đếm tài liệu đính kèm (pdf, docx, xlsx, pptx, archive hoặc materials)
    let materialsArr: any[] = [];
    try {
      if (course.materials) materialsArr = JSON.parse(course.materials);
    } catch {}
    const lessonMaterialsCount = lessons.filter((l: any) =>
      ['pdf', 'docx', 'xlsx', 'pptx', 'archive'].includes(String(l.fileType || ''))
    ).length;

    // Tìm bài học gần nhất mà học viên này đã học trong khóa
    let lastActiveLesson = null;
    if (userId) {
      const recent = await prisma.lessonProgress.findMany({
        where: {
          userId,
          lesson: { courseId },
        },
        orderBy: { updatedAt: 'desc' },
        take: 1,
        include: {
          lesson: true,
        },
      });

      if (recent.length > 0) {
        lastActiveLesson = {
          lessonId: recent[0].lessonId,
          title: recent[0].lesson.title,
          completed: recent[0].completed,
          lastPosition: recent[0].lastPosition,
          updatedAt: recent[0].updatedAt,
        };
      }
    }

    // Khóa học liên quan (tối đa 3 khóa cùng chế độ / danh mục)
    const relatedCourses = await prisma.course.findMany({
      where: {
        id: { not: course.id },
        isFree: course.isFree,
      },
      orderBy: { createdAt: 'desc' },
      take: 3,
      select: {
        id: true,
        title: true,
        thumbnail: true,
        category: true,
        isFree: true,
        price: true,
        originalPrice: true,
        duration: true,
      },
    });

    const { nodes: _omitted, ...courseFields } = course;

    return res.json({
      ...courseFields,
      hasAccess,
      isOwned: hasAccess,
      tree,
      totalChapters: visibleNodes.filter((n: any) => n.type === 'chapter').length,
      totalLessons: lessons.length,
      totalMaterials: materialsArr.length + lessonMaterialsCount,
      completedLessons: completed.length,
      progressPercentage:
        lessons.length > 0 ? Math.round((completed.length / lessons.length) * 100) : 0,
      lastActiveLesson,
      relatedCourses,
    });
  } catch (error: any) {
    return res.status(500).json({ error: 'Failed to fetch course' });
  }
});

// GET /api/watch/:courseId/:lessonId (Kiểm tra quyền sở hữu tại backend trước khi trả nguồn video/tài liệu)
app.get('/api/watch/:courseId/:lessonId', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const courseId = String(req.params.courseId);
    const lessonId = String(req.params.lessonId);
    const userId = req.authUser!.id;

    const course = await prisma.course.findUnique({
      where: { id: courseId },
      include: {
        nodes: {
          where: req.authUser!.role === 'admin' ? {} : { isHidden: false },
          include: {
            progress: { where: { userId } },
          },
        },
      },
    });

    if (!course) {
      return res.status(404).json({ error: 'Khóa học không tồn tại' });
    }

    const hasAccess = await checkCourseAccess(userId, req.authUser!.role, course);
    const currentLesson = course.nodes.find((n) => n.id === lessonId);
    if (!currentLesson) {
      return res.status(404).json({ error: 'Bài học không tồn tại' });
    }

    const tree = buildHierarchyTree(course.nodes, hasAccess, req.authUser!.role === 'admin');
    const findFirstLessonId = (list: any[]): string | null => {
      for (const item of list) {
        if (item.children && item.children.length > 0) {
          const found = findFirstLessonId(item.children);
          if (found) return found;
        } else if (item.type === 'lesson') {
          return item.id;
        }
      }
      return null;
    };
    const firstLessonId = findFirstLessonId(tree);
    const isPreviewAllowed = Boolean(currentLesson.isFreePreview) || currentLesson.id === firstLessonId;

    if (!hasAccess && !isPreviewAllowed) {
      return res.status(403).json({
        error: 'Bạn chưa sở hữu khóa học này. Vui lòng liên hệ Admin để mở khóa.',
        requiresPurchase: true,
        courseId: course.id,
      });
    }

    const parentChapter = course.nodes.find((n) => n.id === currentLesson.parentId);
    const lessonProgress = currentLesson.progress?.[0] || null;

    return res.json({
      course: {
        id: course.id,
        title: course.title,
        category: course.category,
        isFree: course.isFree,
        materials: course.materials,
      },
      hasAccess,
      chapterTitle: parentChapter?.title || null,
      currentLesson: {
        id: currentLesson.id,
        title: currentLesson.title,
        url: currentLesson.url,
        driveFileId: currentLesson.driveFileId,
        fileType: currentLesson.fileType,
        mimeType: currentLesson.mimeType,
        fileSize: currentLesson.fileSize,
        duration: currentLesson.duration,
        isFreePreview: currentLesson.isFreePreview,
        completed: Boolean(lessonProgress?.completed),
        lastPosition: Number(lessonProgress?.lastPosition || 0),
        isBookmarked: Boolean(lessonProgress?.isBookmarked),
        note: lessonProgress?.note || '',
      },
      tree,
    });
  } catch (err) {
    console.error('Watch endpoint error:', err);
    return res.status(500).json({ error: 'Không thể tải dữ liệu bài học' });
  }
});

// POST /api/courses (Admin tạo khóa học mới, hỗ trợ khóa Free hoặc Có phí & Drive tree)
app.post('/api/courses', requireAdmin, async (req: Request, res: Response) => {
  try {
    const {
      title,
      description,
      category,
      thumbnail,
      instructor,
      level,
      duration,
      isFree = false,
      price,
      originalPrice,
      introVideoUrl,
      whatYouWillLearn,
      targetAudience,
      requirements,
      faq,
      materials,
      accessPolicy,
      driveFolderId,
      structureJson,
      tree,
      previewLesson,
    } = req.body;

    if (!title || !category) {
      return res.status(400).json({ error: 'Tiêu đề và danh mục là bắt buộc' });
    }

    const MAX_PRICE = 2_000_000_000;
    const clampPrice = (v: any) => Math.min(MAX_PRICE, Math.max(0, Math.round(Number(v) || 0)));

    const freeFlag = Boolean(isFree);
    const finalPrice = freeFlag ? 0 : clampPrice(price ?? 29000);
    ensureCategoryExists(String(category).trim());

    const course = await prisma.course.create({
      data: {
        title: String(title).trim(),
        description: description || '',
        category: String(category).trim(),
        thumbnail: thumbnail || 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=80',
        instructor: instructor || 'Giảng viên CourseFree',
        level: level || 'Tất cả trình độ',
        duration: duration || null,
        isFree: freeFlag,
        price: finalPrice,
        originalPrice: !freeFlag && originalPrice ? clampPrice(originalPrice) : null,
        introVideoUrl: introVideoUrl || null,
        whatYouWillLearn: typeof whatYouWillLearn === 'string' ? whatYouWillLearn : whatYouWillLearn ? JSON.stringify(whatYouWillLearn) : null,
        targetAudience: typeof targetAudience === 'string' ? targetAudience : targetAudience ? JSON.stringify(targetAudience) : null,
        requirements: typeof requirements === 'string' ? requirements : requirements ? JSON.stringify(requirements) : null,
        faq: typeof faq === 'string' ? faq : faq ? JSON.stringify(faq) : null,
        materials: typeof materials === 'string' ? materials : materials ? JSON.stringify(materials) : null,
        accessPolicy: accessPolicy || 'Truy cập trọn đời trên website',
        driveFolderId: driveFolderId || null,
      },
    });

    // Xử lý cây cấu trúc từ AI JSON hoặc Drive Scan nếu có
    let parsedTree: any[] = [];
    if (Array.isArray(tree) && tree.length > 0) {
      parsedTree = tree;
    } else if (structureJson) {
      try {
        const parsed = typeof structureJson === 'string' ? JSON.parse(structureJson) : structureJson;
        if (Array.isArray(parsed)) {
          parsedTree = parsed;
        } else if (parsed && Array.isArray(parsed.children)) {
          parsedTree = parsed.children;
        }
      } catch (e) {
        console.warn('Lỗi parse JSON cấu trúc khóa học:', e);
        return res.status(400).json({ error: 'Cấu trúc JSON khóa học không hợp lệ, vui lòng kiểm tra lại.' });
      }
    }

    const prependPreviewToTree = (nodes: any[], preview: { title?: string; url?: string }) => {
      if (!preview?.url || !String(preview.url).trim()) return nodes;
      const clearPreview = (items: any[]): any[] =>
        items.map((it) => ({
          ...it,
          isFreePreview: false,
          ...(Array.isArray(it.children) ? { children: clearPreview(it.children) } : {}),
        }));
      const cleaned = clearPreview(nodes);
      const previewNode = {
        type: 'lesson',
        title: String(preview.title || 'Video Học Thử').trim(),
        url: String(preview.url).trim(),
        fileType: 'video',
        isFreePreview: true,
      };
      return [previewNode, ...cleaned];
    };

    if (previewLesson?.url && String(previewLesson.url).trim()) {
      parsedTree = prependPreviewToTree(parsedTree, previewLesson);
    }

    if (parsedTree.length > 0) {
      const flatNodes = flattenHierarchy(parsedTree, course.id);
      for (const node of flatNodes) {
        await prisma.courseNode.create({ data: node });
      }
    } else {
      const defaultChapter = await prisma.courseNode.create({
        data: {
          courseId: course.id,
          type: 'chapter',
          title: 'Chương 01: Giới thiệu & Bắt đầu',
          position: 1,
        },
      });

      await prisma.courseNode.create({
        data: {
          courseId: course.id,
          parentId: defaultChapter.id,
          type: 'lesson',
          title: 'Bài 1: Tổng quan chương trình học',
          url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
          fileType: 'video',
          duration: '10:00',
          isFreePreview: true,
          position: 1,
        },
      });
    }

    return res.status(201).json(course);
  } catch (error: any) {
    console.error('Create course error:', error);
    return res.status(500).json({ error: 'Không thể tạo khóa học trên máy chủ. Vui lòng kiểm tra dữ liệu hoặc thử lại.' });
  }
});

// PUT /api/courses/:id (Admin sửa thông tin)
app.put('/api/courses/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const courseId = String(req.params.id);
    const b = req.body || {};
    const data: any = {};
    const strFields = [
      'title',
      'description',
      'category',
      'thumbnail',
      'instructor',
      'level',
      'duration',
      'introVideoUrl',
      'accessPolicy',
      'driveFolderId',
    ];
    for (const f of strFields) {
      if (typeof b[f] === 'string') data[f] = b[f];
    }
    const jsonFields = ['whatYouWillLearn', 'targetAudience', 'requirements', 'faq', 'materials'];
    for (const f of jsonFields) {
      if (b[f] !== undefined) {
        data[f] = typeof b[f] === 'string' ? b[f] : JSON.stringify(b[f]);
      }
    }
    const MAX_PRICE = 2_000_000_000;
    const clampPrice = (v: any) => Math.min(MAX_PRICE, Math.max(0, Math.round(Number(v) || 0)));

    if (typeof b.isFree === 'boolean') data.isFree = b.isFree;
    if (typeof b.price === 'number') data.price = clampPrice(b.price);
    if (b.originalPrice === null || typeof b.originalPrice === 'number') {
      data.originalPrice = b.originalPrice === null ? null : clampPrice(b.originalPrice);
    }

    const existingCourse = await prisma.course.findUnique({
      where: { id: courseId },
      select: { thumbnail: true },
    });

    // Nếu có gửi kèm structureJson mới thì kiểm tra hợp lệ trước khi cập nhật
    let parsedTree: any[] | null = null;
    if (b.structureJson && (typeof b.structureJson !== 'string' || b.structureJson.trim())) {
      try {
        const parsed =
          typeof b.structureJson === 'string' ? JSON.parse(b.structureJson) : b.structureJson;
        if (Array.isArray(parsed)) {
          parsedTree = parsed;
        } else if (parsed && Array.isArray(parsed.children)) {
          parsedTree = parsed.children;
        } else {
          return res.status(400).json({
            error: 'Cấu trúc JSON phải là mảng hoặc đối tượng có trường children.',
          });
        }
      } catch {
        return res.status(400).json({
          error: 'Cấu trúc JSON khóa học không hợp lệ, vui lòng kiểm tra lại.',
        });
      }
    }

    const updated = await prisma.course.update({
      where: { id: courseId },
      data,
    });
    if (typeof data.category === 'string') {
      ensureCategoryExists(data.category);
    }

    if (parsedTree && parsedTree.length > 0) {
      await prisma.courseNode.deleteMany({ where: { courseId } });
      const flatNodes = flattenHierarchy(parsedTree, courseId);
      for (const node of flatNodes) {
        await prisma.courseNode.create({ data: node });
      }
    }

    if (b.previewLesson?.url && String(b.previewLesson.url).trim()) {
      await prisma.courseNode.updateMany({
        where: { courseId, type: 'lesson' },
        data: { isFreePreview: false },
      });
      await prisma.courseNode.updateMany({
        where: { courseId, parentId: null },
        data: { position: { increment: 1 } },
      });
      const previewUrl = String(b.previewLesson.url).trim();
      await prisma.courseNode.create({
        data: {
          courseId,
          parentId: null,
          type: 'lesson',
          title: String(b.previewLesson.title || 'Video Học Thử').trim(),
          url: previewUrl,
          fileType: 'video',
          isFreePreview: true,
          position: 0,
        },
      });
    }

    if (
      existingCourse?.thumbnail &&
      typeof data.thumbnail === 'string' &&
      data.thumbnail !== existingCourse.thumbnail
    ) {
      await safeDeleteLocalImageIfUnused(existingCourse.thumbnail, courseId).catch(() => {});
    }

    return res.json(updated);
  } catch (error: any) {
    console.error('Update course error:', error);
    return res.status(500).json({ error: 'Không thể cập nhật thông tin khóa học trên máy chủ.' });
  }
});

// DELETE /api/courses/:id (Admin xóa khóa học)
app.delete('/api/courses/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const courseId = String(req.params.id);
    const existingCourse = await prisma.course.findUnique({
      where: { id: courseId },
      select: { thumbnail: true },
    });
    await prisma.course.delete({
      where: { id: courseId },
    });
    if (existingCourse?.thumbnail) {
      await safeDeleteLocalImageIfUnused(existingCourse.thumbnail).catch(() => {});
    }
    return res.json({ success: true });
  } catch (error: any) {
    console.error('Delete course error:', error);
    return res.status(500).json({ error: 'Không thể xóa khóa học trên máy chủ.' });
  }
});

// PUT /api/courses/:id/nodes (Admin cập nhật cây bài học - giữ nguyên ID để không mất tiến độ)
app.put('/api/courses/:id/nodes', requireAdmin, async (req: Request, res: Response) => {
  try {
    const courseId = String(req.params.id);
    const { tree } = req.body;

    if (!Array.isArray(tree)) {
      return res.status(400).json({ error: 'Tree array required' });
    }

    const flatNodes = flattenHierarchy(tree, courseId);
    const keepIds = flatNodes.map((n) => n.id);

    await prisma.$transaction(async (tx) => {
      // Xóa những node đã bị Admin xóa khỏi cây
      await tx.courseNode.deleteMany({
        where: {
          courseId,
          id: { notIn: keepIds },
        },
      });

      // Upsert từng node (giữ nguyên tiến độ của bài học cũ)
      for (const node of flatNodes) {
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
            isFreePreview: node.isFreePreview,
            isHidden: node.isHidden,
            position: node.position,
          },
          create: node,
        });
      }
    });

    return res.json({ success: true });
  } catch (error: any) {
    console.error('Update tree error:', error);
    return res.status(500).json({ error: 'Failed to update tree' });
  }
});

// POST /api/progress (Lưu vị trí, hoàn thành, đánh dấu lưu bài học & ghi chú cá nhân)
app.post('/api/progress', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const { lessonId, completed, lastPosition, isBookmarked, note } = req.body || {};

    if (!lessonId || typeof lessonId !== 'string') {
      return res.status(400).json({ error: 'lessonId required' });
    }

    const lesson = await prisma.courseNode.findUnique({
      where: { id: lessonId },
      include: { course: { select: { id: true, isFree: true } } },
    });
    if (!lesson) {
      return res.status(404).json({ error: 'Bài học không tồn tại' });
    }

    const hasAccess = await checkCourseAccess(req.authUser!.id, req.authUser!.role, lesson.course);
    if (!hasAccess && !lesson.isFreePreview) {
      return res.status(403).json({ error: 'Bạn chưa sở hữu khóa học này' });
    }

    const userId = req.authUser!.id;
    const updateData: any = { updatedAt: new Date() };
    if (typeof completed === 'boolean') {
      updateData.completed = completed;
      if (completed) updateData.completedAt = new Date();
    }
    if (typeof lastPosition === 'number') {
      updateData.lastPosition = lastPosition;
    }
    if (typeof isBookmarked === 'boolean') {
      updateData.isBookmarked = isBookmarked;
    }
    if (typeof note === 'string') {
      updateData.note = note.slice(0, 5000);
    }

    const progress = await prisma.lessonProgress.upsert({
      where: {
        userId_lessonId: { userId, lessonId },
      },
      update: updateData,
      create: {
        userId,
        lessonId,
        completed: completed ?? false,
        lastPosition: lastPosition ?? 0,
        isBookmarked: isBookmarked ?? false,
        note: typeof note === 'string' ? note.slice(0, 5000) : null,
        completedAt: completed ? new Date() : null,
        updatedAt: new Date(),
      },
    });

    return res.json(progress);
  } catch (error: any) {
    console.error('Save progress error:', error);
    return res.status(500).json({ error: 'Failed to save progress' });
  }
});

async function start() {
  try {
    await prepareDatabase();
  } catch (error) {
    console.warn('SQLite WAL unavailable. Continuing with the current journal mode.', error);
  }
  app.listen(PORT, () => {
    console.log(`CourseFree Minimal Backend running at http://localhost:${PORT}`);
  });
}
void start();
