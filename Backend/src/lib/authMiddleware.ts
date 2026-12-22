import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import { prisma } from './prisma';

export const ADMIN_EMAIL = 'maivanhung0604@gmail.com';
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
if (!process.env.SESSION_SECRET) {
  console.warn('[SECURITY] Chưa đặt SESSION_SECRET trong Backend/.env - phiên đăng nhập sẽ mất khi restart server.');
}
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function signSession(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid: userId, exp: Date.now() + SESSION_TTL_MS })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySession(token: string): string | null {
  const [payload, sig] = String(token || '').split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    if (!data.uid || typeof data.exp !== 'number' || data.exp < Date.now()) return null;
    return String(data.uid);
  } catch {
    return null;
  }
}

export type AuthedRequest = Request & {
  authUser?: { id: string; email: string; role: string; name?: string };
};

export async function attachAuthUser(req: AuthedRequest, _res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    const uid = verifySession(token);
    if (uid) {
      const user = await prisma.user.findUnique({ where: { id: uid } });
      if (user) {
        const role = user.email.toLowerCase() === ADMIN_EMAIL ? 'admin' : 'user';
        req.authUser = { id: user.id, email: user.email, role, name: user.name };
      }
    }
  } catch {}
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.authUser) return res.status(401).json({ error: 'Vui lòng đăng nhập' });
  next();
}

export function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.authUser) return res.status(401).json({ error: 'Vui lòng đăng nhập' });
  if (req.authUser.role !== 'admin') {
    return res.status(403).json({ error: 'Chỉ Admin mới có quyền thực hiện' });
  }
  next();
}

/**
 * Kiểm tra quyền truy cập khóa học tại Backend:
 * - Admin luôn có quyền
 * - Khóa miễn phí (isFree === true): yêu cầu đã đăng nhập
 * - Khóa có phí: yêu cầu có bản ghi Enrollment còn hiệu lực
 */
export async function checkCourseAccess(
  userId: string | undefined,
  userRole: string | undefined,
  course: { id: string; isFree: boolean }
): Promise<boolean> {
  if (userRole === 'admin') return true;
  if (!userId) return false;
  if (course.isFree) return true;

  const enrollment = await prisma.enrollment.findUnique({
    where: { userId_courseId: { userId, courseId: course.id } },
  });
  if (!enrollment) return false;
  if (enrollment.expiresAt && enrollment.expiresAt.getTime() < Date.now()) {
    return false;
  }
  return true;
}
