import { Router, Response } from 'express';
import { prisma } from '../lib/prisma';
import { AuthedRequest, requireAuth, requireAdmin } from '../lib/authMiddleware';
import {
  check,
  examQuestion,
  examResult,
  Invalid,
  prompt,
  read,
  visibleLesson,
  visibleQuestion,
  visibleSet,
} from '../grammar/content';
import { draft, expire, finish, noExam, record, sample, start, view } from '../grammar/learning';
import { admin } from '../grammar/admin';

const router = Router();
router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  next();
});
router.use('/admin', requireAdmin);
router.use(['/attempt', '/history', '/review', '/read', '/star'], requireAuth);
type Handler = (req: AuthedRequest, res: Response) => Promise<unknown>;
function route(fn: Handler) {
  return (req: AuthedRequest, res: Response) => {
    fn(req, res)
      .then((data) => res.json(data))
      .catch((err) => {
        if (err instanceof Invalid) return res.status(400).json({ error: err.message });
        console.error('Grammar:', err);
        if (err?.code === 'P1008') {
          const importing = req.params.action === 'import' && req.body?.action === 'commit';
          return res.status(503).json({ error: importing
            ? 'Cơ sở dữ liệu phản hồi quá chậm (P1008). Hãy kiểm tra danh sách chuyên đề trước khi nhập lại.'
            : 'Cơ sở dữ liệu đang bận. Vui lòng thử lại sau ít giây.' });
        }
        if (req.authUser?.role === 'admin' && req.path.startsWith('/admin/')) {
          const code = err?.code || err?.errorCode;
          if (req.params.action === 'import' && req.body?.action === 'commit') {
            if (['EACCES', 'EPERM', 'EROFS'].includes(code)) {
              return res.status(500).json({ error: 'Không ghi được bản sao lưu. Kiểm tra quyền ghi thư mục Backend/prisma/grammar-backups.' });
            }
            if (code === 'ENOSPC') {
              return res.status(507).json({ error: 'Máy chủ không đủ dung lượng để sao lưu dữ liệu ngữ pháp.' });
            }
            if (code === 'P2010') {
              return res.status(500).json({ error: 'Không kiểm tra được cơ sở dữ liệu trước khi sao lưu (P2010). Kiểm tra cấu hình SQLite hoặc MySQL và nhật ký backend.' });
            }
          }
          if (code === 'P2021' || code === 'P2022') {
            return res.status(503).json({
              error:
                'Database thiếu bảng hoặc cột ngữ pháp (' +
                code +
                '). Trong Backend, chạy npm run db:grammar:sqlite nếu dùng SQLite. Với MySQL, kiểm tra migration prisma/grammar.mysql.sql.',
            });
          }
          if (['P1000', 'P1001', 'P1002', 'P1010', 'P2024'].includes(code)) {
            return res
              .status(503)
              .json({ error: 'Không kết nối được database (' + code + '). Kiểm tra cấu hình backend.' });
          }
          if (code === 'P2028') {
            return res
              .status(503)
              .json({ error: 'Giao dịch nhập đã hết thời gian. Kiểm tra tải của database và thử lại.' });
          }
        }
        res.status(500).json({ error: 'Không thể xử lý yêu cầu. Vui lòng thử lại.' });
      });
  };
}
router.post('/admin/:action', route(admin));
router.get(
  '/catalog',
  route(async (req) => {
    const userId = req.authUser?.id;
    const lessonId = req.query.lessonId ? String(req.query.lessonId) : undefined;
    const topicId = req.query.topicId ? String(req.query.topicId) : undefined;
    check(!lessonId || !!topicId, 'Thiếu chuyên đề.');
    const [topics, counts, sets, available, active, stats] = await Promise.all([
      prisma.grammarTopic.findMany({
        where: { published: true },
        orderBy: { position: 'asc' },
        select: {
          id: true,
          title: true,
          position: true,
          lessons: {
            where: visibleLesson,
            orderBy: { position: 'asc' },
            select: {
              id: true,
              title: true,
              minutes: true,
              progress: userId
                ? { where: { userId }, select: { theory: true, practice: true, updatedAt: true } }
                : false,
            },
          },
        },
      }),
      prisma.grammarQuestion.groupBy({ by: ['topicId'], where: examQuestion, _count: true }),
      prisma.grammarSet.findMany({
        where: { topicId, lessonId, OR: [
          { ...visibleSet, exam: false },
          { exam: true, topic: { published: true }, OR: [{ lessonId: null }, { lesson: visibleLesson }] },
        ] },
        select: {
          id: true,
          title: true,
          topicId: true,
          lessonId: true,
          exam: true,
          metadataJson: true,
          seconds: true,
          _count: { select: { items: true } },
        },
        orderBy: { id: 'asc' },
      }),
      prisma.grammarSet.findMany({
        where: { ...visibleSet, exam: true, topicId, lessonId }, select: { id: true },
      }),
      userId
        ? prisma.grammarAttempt.findUnique({
            where: { activeUser: userId },
            select: { id: true, title: true, setId: true },
          })
        : null,
      userId
        ? prisma.grammarAttempt.groupBy({
            by: ['setId'],
            where: { userId, submitted: { not: null } },
            _count: true,
            _max: { score: true },
          })
        : [],
    ]);
    const metrics = new Map(stats.map((x) => [x.setId, x]));
    const playable = new Set(available.map(s => s.id));
    const listed = sets.flatMap(({ metadataJson, ...set }) => {
      const meta = JSON.parse(metadataJson || '{}');
      const entry = meta.catalogue;
      const canStart = playable.has(set.id) && (!entry || entry.questionCount === set._count.items);
      // Only the validated V6 index exposes pending exams. Never send raw metadata or answers.
      if (set.exam && !canStart && !entry) return [];
      if (topicId && meta.scope === 'course_review') return [];
      const category = meta.examCategory;
      const scope = meta.scope || (set.lessonId ? 'lesson' : 'topic');
      const stat = metrics.get(set.id);
      return [{
        ...set,
        canStart,
        section: entry?.section ?? (category === 'quick_check' ? 'quick_checks' :
          category?.startsWith('source_') ? 'source_exams' : 'additional_exams'),
        position: entry?.position ?? Number.MAX_SAFE_INTEGER,
        category,
        scope,
        attempts: stat?._count || 0,
        best: stat?._max.score ?? null,
        activeId: active?.setId === set.id ? active.id : null,
      }];
    }).sort((a, b) => a.position - b.position);
    return {
      active,
      topics: topics.map((t) => ({
        ...t,
        questions: counts.find((c) => c.topicId === t.id)?._count || 0,
        sets: listed.filter(s => s.topicId === t.id && (!lessonId || (s.scope === 'lesson' && s.lessonId === lessonId))
          && (s.scope !== 'course_review' || (t.id === 'grammar-t22' && !s.lessonId))),
        lessons: t.lessons.map((l) => ({ ...l, progress: l.progress?.[0] || null })),
      })),
    };
  }),
);
router.get(
  '/lesson/:id',
  route(async (req) => {
    const l = await prisma.grammarLesson.findFirst({
      where: { ...visibleLesson, id: String(req.params.id) },
    });
    check(l, 'Bài học chưa được xuất bản.');
    return JSON.parse(l.theoryJson);
  }),
);
router.post(
  '/read',
  route(async (req) => {
    const lessonId = String(req.body.lessonId),
      userId = req.authUser!.id;
    check(
      await prisma.grammarLesson.count({ where: { ...visibleLesson, id: lessonId } }),
      'Không tìm thấy bài học.',
    );
    return prisma.grammarProgress.upsert({
      where: { userId_lessonId: { userId, lessonId } },
      create: { userId, lessonId, theory: true },
      update: { theory: true },
    });
  }),
);
router.post(
  '/practice',
  route(async (req) => {
    const userId = req.authUser?.id;
    await noExam(userId);
    const { topicIds = [], lessonId, mode = 'all', setId, count = 50 } = req.body;
    check(
      Number.isInteger(count) &&
        count > 0 &&
        count <= 200 &&
        Array.isArray(topicIds) &&
        topicIds.every((id) => typeof id === 'string'),
      'Chọn từ 1 đến 200 câu.',
    );
    const result = await sample(
      topicIds,
      lessonId ? String(lessonId) : undefined,
      mode,
      count,
      userId,
      setId ? String(setId) : undefined,
      mode === 'all' ? Math.max(0, Number(req.body.offset) || 0) : 0,
    );
    return result;
  }),
);
router.post(
  '/practice/cards',
  route(async (req) => {
    const userId = req.authUser?.id;
    await noExam(userId);
    const ids: string[] = req.body.ids;
    check(
      Array.isArray(ids) && ids.length > 0 && ids.length <= 60 && ids.every((x) => typeof x === 'string'),
      'Mỗi lần tải tối đa 60 câu.',
    );
    const questions = await prisma.grammarQuestion.findMany({
      where: { ...examQuestion, id: { in: ids } },
      include: {
        revision: true,
        reviews: userId
          ? { where: { userId }, select: { starred: true, attempts: true, lastAnswer: true } }
          : false,
      },
    });
    const lookup = new Map(questions.map((q) => [q.id, q]));
    return ids.flatMap((id) => {
      const row = lookup.get(id);
      if (!row) return [];
      const card = read(row),
        saved = row.reviews?.[0];
      const answer = card.questionDisplay ? '' : saved?.lastAnswer || '';
      return [
        {
          ...prompt(id, card),
          version: row.revisionId,
          starred: !!saved?.starred,
          answer,
          ...(answer && saved?.attempts ? { result: examResult(card, answer) } : {}),
        },
      ];
    });
  }),
);
router.get(
  '/question/:id',
  route(async (req) => {
    await noExam(req.authUser?.id);
    const q = await prisma.grammarQuestion.findFirst({
      where: { ...examQuestion, id: String(req.params.id) },
      include: { revision: true },
    });
    check(q, 'Câu hỏi chưa được xuất bản.');
    const userId = req.authUser?.id;
    const saved = userId
      ? await prisma.grammarReview.findUnique({
          where: { userId_questionId: { userId, questionId: q.id } },
          select: { starred: true },
        })
      : null;
    return {
      ...prompt(q.id, read(q)),
      lessonId: q.lessonId,
      version: q.revisionId,
      starred: !!saved?.starred,
    };
  }),
);
router.post(
  '/answer',
  route(async (req) => {
    const userId = req.authUser?.id;
    await noExam(userId);
    const q = await prisma.grammarQuestion.findFirst({
      where: { ...examQuestion, id: String(req.body.id) },
      include: { revision: true, lesson: true },
    });
    check(q && req.body.version === q.revisionId, 'Câu hỏi đã thay đổi. Hãy tải lại.');
    const answer = String(req.body.answer || '')
      .trim()
      .slice(0, 1000);
    check(answer, 'Hãy nhập đáp án.');
    const c = read(q),
      result = examResult(c, answer);
    const correct = result.correct;
    if (userId && correct !== null)
      await prisma.$transaction(async (tx) => {
        await record(tx, userId, q.id, answer, correct);
        const lessonId = q.lessonId;
        if (lessonId)
          await tx.grammarProgress.upsert({
            where: { userId_lessonId: { userId, lessonId } },
            create: { userId, lessonId, practice: true },
            update: { practice: true },
          });
      });
    return { ...result, related: q.lesson ? JSON.parse(q.lesson.theoryJson).summary : null };
  }),
);
router.post(
  '/star',
  route(async (req) => {
    const userId = req.authUser!.id,
      questionId = String(req.body.id),
      starred = req.body.starred === true;
    check(
      await prisma.grammarQuestion.count({ where: { ...examQuestion, id: questionId } }),
      'Câu hỏi đã ẩn.',
    );
    return prisma.grammarReview.upsert({
      where: { userId_questionId: { userId, questionId } },
      create: { userId, questionId, starred },
      update: { starred },
    });
  }),
);
router.post(
  '/review',
  route(async (req) => {
    const userId = req.authUser!.id;
    await noExam(userId);
    const { topicId, mode, page } = req.body;
    const where = {
      userId,
      question: { ...visibleQuestion, ...(topicId ? { topicId: String(topicId) } : {}) },
      ...(mode === 'star'
        ? { starred: true }
        : mode === 'due'
          ? { due: { lte: new Date() } }
          : { wrong: { gt: 0 } }),
    };
    const [rows, total, stats] = await Promise.all([
      prisma.grammarReview.findMany({
        where,
        include: { question: { include: { revision: true } } },
        orderBy: [{ due: 'asc' }, { questionId: 'asc' }],
        take: 15,
        skip: Math.max(0, Number(page) || 0) * 15,
      }),
      prisma.grammarReview.count({ where }),
      prisma.grammarReview.findMany({
        where: { userId, question: visibleQuestion, attempts: { gt: 0 } },
        select: { question: { select: { topicId: true } }, attempts: true, wrong: true },
      }),
    ]);
    const weak = new Map<string, { topicId: string; wrong: number; attempts: number }>();
    for (const s of stats) {
      const id = s.question.topicId;
      const t = weak.get(id) || { topicId: id, wrong: 0, attempts: 0 };
      t.wrong += s.wrong;
      t.attempts += s.attempts;
      weak.set(id, t);
    }
    return {
      total,
      weak: [...weak.values()]
        .filter((t) => t.wrong)
        .sort((a, b) => b.wrong / b.attempts - a.wrong / a.attempts),
      rows: rows.map(({ question: q, starred, due, stage, wrong, lastAnswer }) => ({
        ...prompt(q.id, read(q)),
        starred,
        due,
        stage,
        wrong,
        lastAnswer,
        topicId: q.topicId,
        result: lastAnswer || wrong ? examResult(read(q), lastAnswer || '') : undefined,
      })),
    };
  }),
);
router.post(
  '/attempt/start',
  route(async (req) => {
    const { id, topicId, lessonId } = req.body;
    return view(await start(req.authUser!.id, String(id), topicId ? String(topicId) : undefined,
      lessonId == null ? lessonId : String(lessonId)));
  }),
);
router.post(
  '/attempt/:action/:id',
  route(async (req) => {
    const { action, id } = req.params;
    const userId = req.authUser!.id;
    const a = await prisma.grammarAttempt.findFirst({ where: { id: String(id), userId } });
    check(a, 'Không tìm thấy lượt thi.');
    if (a.submitted) await noExam(userId);
    if (action === 'save' && !a.submitted) {
      const saved = await prisma.grammarAttempt.updateMany({
        where: { id: a.id, submitted: null, deadline: { gt: new Date() } },
        data: draft(a, req.body),
      });
      if (saved.count) return { saved: true };
    }
    return view(await finish(a, action === 'submit' ? req.body : undefined));
  }),
);
router.get(
  '/history',
  route(async (req) => {
    const userId = req.authUser!.id;
    return prisma.grammarAttempt.findMany({
      where: {
        userId,
        submitted: { not: null },
        ...(req.query.setId ? { setId: String(req.query.setId) } : {}),
      },
      orderBy: { started: 'desc' },
      take: 20,
      skip: Math.max(0, Number(req.query.page) || 0) * 20,
      select: { id: true, setId: true, title: true, score: true, submitted: true },
    });
  }),
);
setInterval(() => expire().catch((e) => console.error('Grammar deadline', e)), 15000).unref();
export default router;
