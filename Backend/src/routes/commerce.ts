import { Router, Request, Response } from 'express';
import crypto from 'crypto';
import { prisma } from '../lib/prisma';
import { AuthedRequest, requireAuth, requireAdmin } from '../lib/authMiddleware';
import { grantDriveAccess, revokeDriveAccess } from '../lib/driveShare';
import { extractDriveFileId } from '../lib/tree';

async function shareCourseDriveResources(
  courseId: string,
  driveFolderId: string | null | undefined,
  email: string
): Promise<{ driveShared: boolean; driveNote: string }> {
  const targets = new Set<string>();
  if (driveFolderId) {
    targets.add(driveFolderId);
  } else {
    const nodes = await prisma.courseNode.findMany({
      where: { courseId, type: 'lesson' },
      select: { url: true, driveFileId: true },
    });
    for (const n of nodes) {
      const fid = n.driveFileId || extractDriveFileId(n.url);
      if (fid) targets.add(fid);
    }
  }

  if (targets.size === 0) {
    return {
      driveShared: false,
      driveNote: 'Đã cấp quyền trên web (khóa học chưa có file/thư mục Google Drive).',
    };
  }

  let okCount = 0;
  let skipped = false;
  let lastError = '';

  const results = await Promise.all(
    Array.from(targets).map((id) => grantDriveAccess(id, email))
  );

  for (const r of results) {
    if (r.ok) okCount++;
    else if (r.skipped) skipped = true;
    else if (r.error) lastError = r.error;
  }

  if (okCount > 0 && okCount === targets.size) {
    return {
      driveShared: true,
      driveNote: `Đã cấp quyền trên web & tự động chia sẻ ${okCount} mục Google Drive cho ${email}.`,
    };
  }
  if (okCount > 0) {
    return {
      driveShared: true,
      driveNote: `Đã chia sẻ ${okCount}/${targets.size} mục Drive cho ${email}. (${lastError})`,
    };
  }
  if (skipped) {
    return {
      driveShared: false,
      driveNote: 'Đã cấp quyền trên web (chưa cấu hình Service Account để tự share Drive).',
    };
  }
  return {
    driveShared: false,
    driveNote: `Đã cấp quyền trên web, nhưng share Drive lỗi: ${lastError}`,
  };
}

async function revokeCourseDriveResources(
  courseId: string,
  driveFolderId: string | null | undefined,
  email: string
) {
  const targets = new Set<string>();
  if (driveFolderId) {
    targets.add(driveFolderId);
  } else {
    const nodes = await prisma.courseNode.findMany({
      where: { courseId, type: 'lesson' },
      select: { url: true, driveFileId: true },
    });
    for (const n of nodes) {
      const fid = n.driveFileId || extractDriveFileId(n.url);
      if (fid) targets.add(fid);
    }
  }
  await Promise.all(
    Array.from(targets).map((id) => revokeDriveAccess(id, email).catch(() => {}))
  );
}

const router = Router();

function generateOrderCode(): string {
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  const timePart = Date.now().toString().slice(-4);
  return `CF${timePart}${rand}`;
}

async function grantEnrollmentsForOrder(order: {
  id: string;
  userId: string;
  courseId: string | null;
  comboId: string | null;
}) {
  if (order.courseId) {
    await prisma.enrollment.upsert({
      where: { userId_courseId: { userId: order.userId, courseId: order.courseId } },
      update: { orderId: order.id },
      create: {
        userId: order.userId,
        courseId: order.courseId,
        source: 'purchase',
        orderId: order.id,
      },
    });
  }

  if (order.comboId) {
    const comboItems = await prisma.comboItem.findMany({
      where: { comboId: order.comboId },
      select: { courseId: true },
    });

    for (const item of comboItems) {
      await prisma.enrollment.upsert({
        where: { userId_courseId: { userId: order.userId, courseId: item.courseId } },
        update: { orderId: order.id },
        create: {
          userId: order.userId,
          courseId: item.courseId,
          source: 'combo',
          orderId: order.id,
        },
      });
    }
  }
}

function buildPaymentInfo(orderCode: string, amount: number) {
  const bankId = (process.env.VIETQR_BANK_ID || 'MB').trim();
  const accountNo = (process.env.VIETQR_ACCOUNT_NO || '0000000000').trim();
  const accountName = (process.env.VIETQR_ACCOUNT_NAME || 'COURSEFREE').trim();
  const qrUrl = `https://img.vietqr.io/image/${encodeURIComponent(bankId)}-${encodeURIComponent(
    accountNo
  )}-compact2.png?amount=${amount}&addInfo=${encodeURIComponent(orderCode)}&accountName=${encodeURIComponent(
    accountName
  )}`;
  return { bankId, accountNo, accountName, transferContent: orderCode, qrUrl };
}

// ==========================================
// COMBOS
// ==========================================
router.get('/combos', async (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.authUser?.id;
    const combos = await prisma.combo.findMany({
      where: req.authUser?.role === 'admin' ? {} : { isActive: true },
      orderBy: { createdAt: 'desc' },
      include: {
        items: {
          include: {
            course: {
              select: {
                id: true,
                title: true,
                thumbnail: true,
                category: true,
                price: true,
                isFree: true,
              },
            },
          },
        },
      },
    });

    let ownedCourseIds = new Set<string>();
    if (userId) {
      const enrollments = await prisma.enrollment.findMany({
        where: { userId },
        select: { courseId: true },
      });
      ownedCourseIds = new Set(enrollments.map((e) => e.courseId));
    }

    const formatted = combos.map((combo) => {
      const courses = combo.items.map((i) => i.course);
      const isOwned = courses.length > 0 && courses.every((c) => ownedCourseIds.has(c.id));
      return {
        id: combo.id,
        title: combo.title,
        description: combo.description,
        thumbnail: combo.thumbnail,
        price: combo.price,
        originalPrice: combo.originalPrice,
        isActive: combo.isActive,
        courses,
        isOwned,
        createdAt: combo.createdAt,
      };
    });

    return res.json(formatted);
  } catch (err) {
    console.error('Fetch combos error:', err);
    return res.status(500).json({ error: 'Không thể tải danh sách combo' });
  }
});

router.get('/combos/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const comboId = String(req.params.id);
    const userId = req.authUser?.id;

    const combo = await prisma.combo.findUnique({
      where: { id: comboId },
      include: {
        items: {
          include: {
            course: {
              include: {
                _count: { select: { nodes: { where: { type: 'lesson' } } } },
              },
            },
          },
        },
      },
    });

    if (!combo) {
      return res.status(404).json({ error: 'Không tìm thấy gói combo' });
    }

    let ownedCourseIds = new Set<string>();
    if (userId) {
      const enrollments = await prisma.enrollment.findMany({
        where: { userId },
        select: { courseId: true },
      });
      ownedCourseIds = new Set(enrollments.map((e) => e.courseId));
    }

    const courses = combo.items.map((i) => ({
      id: i.course.id,
      title: i.course.title,
      description: i.course.description,
      thumbnail: i.course.thumbnail,
      category: i.course.category,
      price: i.course.price,
      originalPrice: i.course.originalPrice,
      duration: i.course.duration,
      level: i.course.level,
      isFree: i.course.isFree,
      lessonsCount: i.course._count.nodes,
      isOwned: i.course.isFree || ownedCourseIds.has(i.course.id),
    }));

    const isOwned = courses.length > 0 && courses.every((c) => ownedCourseIds.has(c.id));

    return res.json({
      id: combo.id,
      title: combo.title,
      description: combo.description,
      thumbnail: combo.thumbnail,
      price: combo.price,
      originalPrice: combo.originalPrice,
      isActive: combo.isActive,
      courses,
      isOwned,
      createdAt: combo.createdAt,
      updatedAt: combo.updatedAt,
    });
  } catch (err) {
    console.error('Fetch combo detail error:', err);
    return res.status(500).json({ error: 'Không thể tải chi tiết combo' });
  }
});

router.post('/combos', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { title, description, thumbnail, price, originalPrice, courseIds, isActive } = req.body;
    if (!title || !Array.isArray(courseIds) || courseIds.length === 0) {
      return res.status(400).json({ error: 'Tên combo và danh sách khóa học là bắt buộc' });
    }

    const combo = await prisma.combo.create({
      data: {
        title: String(title).trim(),
        description: String(description || ''),
        thumbnail:
          thumbnail ||
          'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=80',
        price: Math.max(0, Number(price) || 0),
        originalPrice: originalPrice ? Math.max(0, Number(originalPrice)) : null,
        isActive: isActive !== false,
        items: {
          create: Array.from(new Set(courseIds.map(String))).map((cid) => ({ courseId: cid })),
        },
      },
    });
    return res.status(201).json(combo);
  } catch (err) {
    console.error('Create combo error:', err);
    return res.status(500).json({ error: 'Không thể tạo combo' });
  }
});

router.put('/combos/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const comboId = String(req.params.id);
    const { title, description, thumbnail, price, originalPrice, courseIds, isActive } = req.body || {};

    if (!title || !Array.isArray(courseIds) || courseIds.length === 0) {
      return res.status(400).json({ error: 'Tên combo và danh sách khóa học là bắt buộc' });
    }

    const uniqueCourseIds = Array.from(new Set(courseIds.map(String)));

    const updated = await prisma.$transaction(async (tx) => {
      await tx.comboItem.deleteMany({ where: { comboId } });
      return tx.combo.update({
        where: { id: comboId },
        data: {
          title: String(title).trim(),
          description: String(description || ''),
          ...(thumbnail ? { thumbnail: String(thumbnail).trim() } : {}),
          price: Math.max(0, Number(price) || 0),
          originalPrice: originalPrice ? Math.max(0, Number(originalPrice)) : null,
          ...(typeof isActive === 'boolean' ? { isActive } : {}),
          items: {
            create: uniqueCourseIds.map((cid) => ({ courseId: cid })),
          },
        },
      });
    });

    return res.json(updated);
  } catch (err) {
    console.error('Update combo error:', err);
    return res.status(500).json({ error: 'Không thể cập nhật combo' });
  }
});

router.delete('/combos/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    await prisma.combo.delete({ where: { id: String(req.params.id) } });
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: 'Không thể xóa combo' });
  }
});

// ==========================================
// ORDERS & CHECKOUT
// ==========================================
router.post('/orders', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.authUser!.id;
    const { courseId, comboId, paymentMethod = 'bank_transfer' } = req.body || {};

    if ((!courseId && !comboId) || (courseId && comboId)) {
      return res.status(400).json({ error: 'Chỉ định courseId hoặc comboId để thanh toán' });
    }

    let amount = 0;
    let itemTitle = '';

    if (courseId) {
      const course = await prisma.course.findUnique({ where: { id: String(courseId) } });
      if (!course) return res.status(404).json({ error: 'Khóa học không tồn tại' });
      if (course.isFree || course.price <= 0) {
        return res.status(400).json({ error: 'Khóa học này miễn phí, không cần mua' });
      }
      const existingEnroll = await prisma.enrollment.findUnique({
        where: { userId_courseId: { userId, courseId: course.id } },
      });
      if (existingEnroll) {
        return res.status(409).json({ error: 'Bạn đã sở hữu khóa học này rồi' });
      }
      amount = course.price;
      itemTitle = course.title;
    } else if (comboId) {
      const combo = await prisma.combo.findUnique({
        where: { id: String(comboId) },
        include: { items: true },
      });
      if (!combo || !combo.isActive) {
        return res.status(404).json({ error: 'Combo không tồn tại hoặc đã ngừng bán' });
      }
      amount = combo.price;
      itemTitle = combo.title;
    }

    // Kiểm tra nếu user đã có đơn pending cho cùng khóa/combo trong 30 phút thì dùng lại tránh spam
    const recentPending = await prisma.order.findFirst({
      where: {
        userId,
        courseId: courseId ? String(courseId) : null,
        comboId: comboId ? String(comboId) : null,
        status: 'pending',
        createdAt: { gte: new Date(Date.now() - 30 * 60 * 1000) },
      },
    });

    if (recentPending) {
      return res.json({
        order: recentPending,
        itemTitle,
        paymentInfo: buildPaymentInfo(recentPending.orderCode, recentPending.amount),
      });
    }

    const order = await prisma.order.create({
      data: {
        orderCode: generateOrderCode(),
        userId,
        courseId: courseId ? String(courseId) : null,
        comboId: comboId ? String(comboId) : null,
        amount,
        status: 'pending',
        paymentMethod: String(paymentMethod),
      },
    });

    return res.status(201).json({
      order,
      itemTitle,
      paymentInfo: buildPaymentInfo(order.orderCode, order.amount),
    });
  } catch (err) {
    console.error('Create order error:', err);
    return res.status(500).json({ error: 'Không thể tạo đơn hàng' });
  }
});

router.get('/orders/my', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const orders = await prisma.order.findMany({
      where: { userId: req.authUser!.id },
      orderBy: { createdAt: 'desc' },
      include: {
        course: { select: { id: true, title: true, thumbnail: true } },
        combo: { select: { id: true, title: true, thumbnail: true } },
      },
    });
    return res.json(orders);
  } catch {
    return res.status(500).json({ error: 'Không thể tải lịch sử giao dịch' });
  }
});

router.get('/orders/:orderCode', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const order = await prisma.order.findUnique({
      where: { orderCode: String(req.params.orderCode) },
      include: {
        course: { select: { id: true, title: true } },
        combo: { select: { id: true, title: true } },
      },
    });
    if (!order) return res.status(404).json({ error: 'Đơn hàng không tồn tại' });
    if (order.userId !== req.authUser!.id && req.authUser!.role !== 'admin') {
      return res.status(403).json({ error: 'Không có quyền xem đơn hàng này' });
    }
    return res.json({
      order,
      paymentInfo: buildPaymentInfo(order.orderCode, order.amount),
    });
  } catch {
    return res.status(500).json({ error: 'Không thể kiểm tra đơn hàng' });
  }
});

// Admin xác nhận giao dịch thủ công & cấp quyền
router.post('/orders/:id/confirm', requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    const orderId = String(req.params.id);
    const { action = 'approve', paymentNote } = req.body || {};

    const order = await prisma.order.findUnique({ where: { id: orderId } });
    if (!order) return res.status(404).json({ error: 'Đơn hàng không tồn tại' });

    if (action === 'cancel' || action === 'fail') {
      const updated = await prisma.order.update({
        where: { id: orderId },
        data: {
          status: action === 'cancel' ? 'cancelled' : 'failed',
          paymentNote: paymentNote ? String(paymentNote) : order.paymentNote,
          confirmedBy: req.authUser!.email,
        },
      });
      return res.json({ success: true, order: updated });
    }

    if (order.status === 'paid') {
      await grantEnrollmentsForOrder(order);
      return res.json({ success: true, order, message: 'Đơn đã được kích hoạt trước đó' });
    }

    const updated = await prisma.order.update({
      where: { id: orderId },
      data: {
        status: 'paid',
        paidAt: new Date(),
        confirmedBy: req.authUser!.email,
        paymentNote: paymentNote ? String(paymentNote) : order.paymentNote,
      },
    });

    await grantEnrollmentsForOrder(updated);
    return res.json({ success: true, order: updated });
  } catch (err) {
    console.error('Confirm order error:', err);
    return res.status(500).json({ error: 'Không thể xác nhận đơn hàng' });
  }
});

// Webhook thanh toán (bảo vệ bằng PAYMENT_WEBHOOK_SECRET)
router.post('/payments/webhook', async (req: Request, res: Response) => {
  try {
    const secret = (process.env.PAYMENT_WEBHOOK_SECRET || '').trim();
    const provided = String(req.headers['x-payment-secret'] || '');
    if (!secret) {
      return res.status(503).json({ error: 'PAYMENT_WEBHOOK_SECRET chưa được cấu hình' });
    }
    const a = Buffer.from(provided);
    const b = Buffer.from(secret);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return res.status(401).json({ error: 'Chữ ký webhook không hợp lệ' });
    }

    const { orderCode, amount, status = 'paid', note } = req.body || {};
    if (!orderCode) return res.status(400).json({ error: 'Thiếu orderCode' });

    const order = await prisma.order.findUnique({ where: { orderCode: String(orderCode) } });
    if (!order) return res.status(404).json({ error: 'Không tìm thấy đơn hàng' });

    if (status !== 'paid') {
      await prisma.order.update({
        where: { id: order.id },
        data: { status: 'failed', paymentNote: note ? String(note) : 'Thanh toán thất bại' },
      });
      return res.json({ success: true, status: 'failed' });
    }

    if (typeof amount === 'number' && amount < order.amount) {
      return res.status(400).json({ error: 'Số tiền thanh toán chưa đủ' });
    }

    if (order.status !== 'paid') {
      const updated = await prisma.order.update({
        where: { id: order.id },
        data: {
          status: 'paid',
          paidAt: new Date(),
          confirmedBy: 'payment_webhook',
          paymentNote: note ? String(note) : 'Xác nhận tự động qua webhook',
        },
      });
      await grantEnrollmentsForOrder(updated);
    }

    return res.json({ success: true, orderCode: order.orderCode, status: 'paid' });
  } catch (err) {
    console.error('Webhook error:', err);
    return res.status(500).json({ error: 'Webhook processing failed' });
  }
});

// ==========================================
// ADMIN ORDERS & ENROLLMENTS MANAGEMENT
// ==========================================
router.get('/admin/orders', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const orders = await prisma.order.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        user: { select: { id: true, email: true, name: true } },
        course: { select: { id: true, title: true } },
        combo: { select: { id: true, title: true } },
      },
    });
    return res.json(orders);
  } catch {
    return res.status(500).json({ error: 'Failed to load orders' });
  }
});

router.delete('/admin/orders/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const orderId = String(req.params.id);
    await prisma.order.delete({ where: { id: orderId } });
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: 'Không thể xóa hóa đơn này' });
  }
});

router.get('/admin/enrollments', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const list = await prisma.enrollment.findMany({
      where: { course: { isFree: false } },
      orderBy: { grantedAt: 'desc' },
      take: 150,
      include: {
        user: { select: { id: true, email: true, name: true } },
        course: { select: { id: true, title: true, price: true, isFree: true } },
      },
    });
    return res.json(list);
  } catch {
    return res.status(500).json({ error: 'Failed to load enrollments' });
  }
});

router.post('/admin/enrollments', requireAdmin, async (req: AuthedRequest, res: Response) => {
  try {
    const { email, courseId, amount } = req.body || {};
    if (!email || !courseId) {
      return res.status(400).json({ error: 'Email học viên và khóa học là bắt buộc' });
    }
    const cleanEmail = String(email).trim().toLowerCase();
    const course = await prisma.course.findUnique({ where: { id: String(courseId) } });
    if (!course) return res.status(404).json({ error: 'Khóa học không tồn tại' });
    if (course.isFree) {
      return res.status(400).json({ error: 'Khóa học miễn phí không cần cấp quyền thủ công' });
    }

    let user = await prisma.user.findUnique({ where: { email: cleanEmail } });
    if (!user) {
      user = await prisma.user.create({
        data: {
          email: cleanEmail,
          name: cleanEmail.split('@')[0],
          role: 'user',
        },
      });
    }

    const existing = await prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: user.id, courseId: course.id } },
    });

    const finalAmount =
      typeof amount === 'number' && amount >= 0 ? amount : Number(course.price || 0);

    let orderId = existing?.orderId || null;
    if (!existing) {
      const order = await prisma.order.create({
        data: {
          orderCode: generateOrderCode(),
          userId: user.id,
          courseId: course.id,
          amount: finalAmount,
          status: 'paid',
          paymentMethod: 'admin_grant',
          confirmedBy: req.authUser?.email || 'admin',
          paidAt: new Date(),
          paymentNote: 'Kích hoạt khóa học qua Admin',
        },
      });
      orderId = order.id;
    }

    const enrollment = await prisma.enrollment.upsert({
      where: { userId_courseId: { userId: user.id, courseId: course.id } },
      update: { source: 'admin_grant', grantedAt: new Date(), orderId },
      create: {
        userId: user.id,
        courseId: course.id,
        source: 'admin_grant',
        orderId,
      },
    });

    // Tự động share quyền xem Google Drive (Folder hoặc từng file bài học) cho Gmail học viên
    const { driveShared, driveNote } = await shareCourseDriveResources(
      course.id,
      course.driveFolderId,
      cleanEmail
    );

    return res.status(201).json({ success: true, enrollment, driveShared, driveNote });
  } catch (err) {
    console.error('Manual grant error:', err);
    return res.status(500).json({ error: 'Không thể cấp quyền học' });
  }
});

router.delete('/admin/enrollments/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const existing = await prisma.enrollment.findUnique({
      where: { id },
      include: {
        user: { select: { email: true } },
        course: { select: { id: true, driveFolderId: true } },
      },
    });
    if (existing?.orderId) {
      await prisma.order.updateMany({
        where: { id: existing.orderId, paymentMethod: 'admin_grant' },
        data: { status: 'cancelled' },
      });
    }
    if (existing?.course && existing?.user?.email) {
      await revokeCourseDriveResources(
        existing.course.id,
        existing.course.driveFolderId,
        existing.user.email
      );
    }
    await prisma.enrollment.delete({ where: { id } });
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: 'Không thể thu hồi quyền học' });
  }
});

// Tổng hợp doanh thu sau khi kích hoạt khóa học thành công
router.get('/admin/revenue', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const paidOrders = await prisma.order.findMany({
      where: { status: 'paid' },
      orderBy: { paidAt: 'desc' },
      include: {
        user: { select: { email: true, name: true } },
        course: { select: { id: true, title: true, price: true, category: true } },
        combo: { select: { id: true, title: true, price: true } },
      },
    });

    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    let totalRevenue = 0;
    let todayRevenue = 0;
    let monthRevenue = 0;

    const byItemMap = new Map<
      string,
      { id: string; title: string; type: 'course' | 'combo'; count: number; revenue: number }
    >();

    for (const o of paidOrders) {
      const amt = Number(o.amount || 0);
      totalRevenue += amt;
      const paidTs = (o.paidAt || o.createdAt).getTime();
      if (paidTs >= startOfToday) todayRevenue += amt;
      if (paidTs >= startOfMonth) monthRevenue += amt;

      const key = o.courseId ? `c_${o.courseId}` : o.comboId ? `cb_${o.comboId}` : `other`;
      const title = o.course?.title || o.combo?.title || 'Khác';
      const type = o.comboId ? 'combo' : 'course';
      const prev = byItemMap.get(key) || {
        id: o.courseId || o.comboId || 'other',
        title,
        type,
        count: 0,
        revenue: 0,
      };
      prev.count += 1;
      prev.revenue += amt;
      byItemMap.set(key, prev);
    }

    const revenueByCourse = Array.from(byItemMap.values()).sort((a, b) => b.revenue - a.revenue);

    return res.json({
      totalRevenue,
      todayRevenue,
      monthRevenue,
      totalPaidActivations: paidOrders.length,
      revenueByCourse,
      recentTransactions: paidOrders.slice(0, 20),
    });
  } catch (err) {
    console.error('Revenue error:', err);
    return res.status(500).json({ error: 'Không thể tổng hợp doanh thu' });
  }
});

// ==========================================
// MY COURSES (KHÓA HỌC CỦA TÔI)
// ==========================================
router.get('/my-courses', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.authUser!.id;

    // 1. Lấy tất cả khóa học user đã sở hữu qua Enrollment
    const enrollments = await prisma.enrollment.findMany({
      where: { userId },
      include: {
        course: {
          include: {
            nodes: {
              where: { type: 'lesson', isHidden: false },
              orderBy: { position: 'asc' },
              select: {
                id: true,
                title: true,
                position: true,
                progress: {
                  where: { userId },
                  select: { completed: true, updatedAt: true },
                },
              },
            },
          },
        },
      },
    });

    // 2. Lấy các khóa Free mà user đã bắt đầu học (có tiến độ) để user tiện theo dõi chung
    const freeCoursesWithProgress = await prisma.course.findMany({
      where: {
        isFree: true,
        nodes: { some: { progress: { some: { userId } } } },
      },
      include: {
        nodes: {
          where: { type: 'lesson', isHidden: false },
          orderBy: { position: 'asc' },
          select: {
            id: true,
            title: true,
            position: true,
            progress: {
              where: { userId },
              select: { completed: true, updatedAt: true },
            },
          },
        },
      },
    });

    const courseMap = new Map<string, any>();

    const formatCourse = (course: any, grantedAt: Date, source: string) => {
      const lessons = course.nodes || [];
      const totalLessons = lessons.length;
      const completedLessons = lessons.filter(
        (l: any) => l.progress && l.progress.length > 0 && l.progress[0].completed
      ).length;
      const progressPercentage =
        totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

      // Tìm bài học gần nhất (updatedAt lớn nhất)
      let lastLesson: { id: string; title: string; updatedAt: Date } | null = null;
      for (const l of lessons) {
        const p = l.progress?.[0];
        if (p && (!lastLesson || new Date(p.updatedAt) > new Date(lastLesson.updatedAt))) {
          lastLesson = { id: l.id, title: l.title, updatedAt: p.updatedAt };
        }
      }

      let status: 'not_started' | 'in_progress' | 'completed' = 'not_started';
      if (totalLessons > 0 && completedLessons === totalLessons) {
        status = 'completed';
      } else if (completedLessons > 0 || lastLesson) {
        status = 'in_progress';
      }

      return {
        id: course.id,
        title: course.title,
        description: course.description,
        thumbnail: course.thumbnail,
        category: course.category,
        isFree: course.isFree,
        totalLessons,
        completedLessons,
        progressPercentage,
        firstLessonId: lessons[0]?.id || null,
        lastLesson,
        lastAccessedAt: lastLesson?.updatedAt || null,
        grantedAt,
        source,
        learningStatus: status,
      };
    };

    for (const enr of enrollments) {
      if (enr.expiresAt && enr.expiresAt.getTime() < Date.now()) continue;
      courseMap.set(enr.course.id, formatCourse(enr.course, enr.grantedAt, enr.source));
    }

    for (const fc of freeCoursesWithProgress) {
      if (!courseMap.has(fc.id)) {
        courseMap.set(fc.id, formatCourse(fc, fc.createdAt, 'free'));
      }
    }

    // Ưu tiên các khóa đang học gần đây lên đầu
    const list = Array.from(courseMap.values()).sort((a, b) => {
      const aRecent = a.lastAccessedAt ? new Date(a.lastAccessedAt).getTime() : 0;
      const bRecent = b.lastAccessedAt ? new Date(b.lastAccessedAt).getTime() : 0;
      if (aRecent !== bRecent) return bRecent - aRecent;
      return new Date(b.grantedAt).getTime() - new Date(a.grantedAt).getTime();
    });

    return res.json(list);
  } catch (err) {
    console.error('My courses error:', err);
    return res.status(500).json({ error: 'Không thể tải danh sách khóa học của tôi' });
  }
});

// Danh sách học viên trong hệ thống cho Admin (kèm khóa đã mở & tổng chi tiêu)
router.get('/admin/users', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      take: 200,
      select: {
        id: true,
        email: true,
        name: true,
        image: true,
        role: true,
        createdAt: true,
        enrollments: {
          select: {
            id: true,
            source: true,
            grantedAt: true,
            course: { select: { id: true, title: true, price: true, isFree: true } },
          },
        },
        orders: {
          where: { status: 'paid' },
          select: { amount: true },
        },
        _count: {
          select: {
            enrollments: true,
            progress: true,
          },
        },
      },
    });

    const formatted = users.map((u) => ({
      ...u,
      totalSpent: (u.orders || []).reduce((sum, o) => sum + Number(o.amount || 0), 0),
    }));

    return res.json(formatted);
  } catch (err) {
    console.error('Admin users error:', err);
    return res.status(500).json({ error: 'Không thể tải danh sách học viên' });
  }
});

export default router;
