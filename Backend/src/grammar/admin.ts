import { sourceQueue, activateExams, approveKeys, examKeys, answerStats } from './answerReview';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { AuthedRequest } from '../lib/authMiddleware';
import { prisma } from '../lib/prisma';
import { adapt, authored, commit, inspect, Plan } from './import';
import {
  check,
  digest,
  canGrade,
  Invalid,
  read,
  validateTheory,
  visibleQuestion,
  examQuestion,
} from './content';
import { inScope } from './v5';
import { sample } from './learning';

// One bounded upload at a time. Only the administrator can upload or commit.
let upload:
  | { token: string; bytes: number; parts: Buffer[]; plan?: Plan; written: number; busy: boolean }
  | undefined;
let timer: NodeJS.Timeout;
function touch() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (!upload?.busy) upload = undefined;
  }, 600000);
  timer.unref();
}
async function ingest(b: any, reviewerId: string) {
  if (b.action === 'begin') {
    check(!upload?.busy, 'Đang nhập một tệp khác.');
    upload = { token: randomUUID(), bytes: 0, parts: [], written: 0, busy: false };
    touch();
    return { token: upload.token };
  }
  const job = upload;
  check(job && job.token === b.token, 'Phiên nhập đã hết hạn. Hãy tải lại tệp.');
  touch();
  if (b.action === 'status') return { written: job.written };
  check(!job.busy, 'Đang xử lý.');
  if (b.action === 'part') {
    check(
      !job.plan && b.index === job.parts.length && job.parts.length < 144 && typeof b.data === 'string',
      'Sai thứ tự gói.',
    );
    const bytes = Buffer.from(b.data, 'base64');
    check(job.bytes + bytes.length <= 64 * 1024 * 1024, 'Tệp vượt quá 64 MB.');
    job.parts.push(bytes);
    job.bytes += bytes.length;
    return { bytes: job.bytes };
  }
  if (b.action === 'preview') {
    let json;
    try {
      json = JSON.parse(
        Buffer.concat(job.parts)
          .toString('utf8')
          .replace(/^\uFEFF/, ''),
      );
    } catch {
      throw new Invalid('JSON không hợp lệ. Chưa ghi dữ liệu.');
    }
    job.parts = [];
    if (b.mode === 'replace') check(['5.0.0', '6.0.0', '7.0.0', '8.0.0', '9.0.0'].includes(json?.packageVersion), 'Chọn đúng tệp ALL_IN_ONE_V9.');
    if (b.version) check(json?.packageVersion === b.version, 'Cần đúng phiên bản ALL_IN_ONE_V9.');
    const plan = adapt(json, b.mode === 'answers', reviewerId);
    check((b.mode === 'replace') === plan.replace, 'Hãy dùng chế độ thay thế với gói V9.');
    const preview = await inspect(plan);
    job.plan = plan;
    return preview.summary;
  }
  check(job.plan && b.action === 'commit', 'Cần xem trước dữ liệu.');
  if (job.plan.replace) check(b.confirmReplace === true, 'Cần xác nhận thay thế riêng 22 chuyên đề.');
  job.busy = true;
  try {
    const result = await commit(job.plan, (n) => {
      job.written = n;
    });
    upload = undefined;
    return result;
  } finally {
    job.busy = false;
  }
}
function title(value: unknown) {
  check(typeof value === 'string' && value.trim().length, 'Thiếu nội dung.');
  return value.trim();
}
function integer(v: any, max = 10000) {
  check(Number.isInteger(v) && v > 0 && v <= max, 'Số không hợp lệ.');
  return v;
}
export async function admin(req: AuthedRequest) {
  const b = req.body || {},
    id = String(b.id || ''),
    published = b.published === true;
  const topicId = String(b.topicId || ''),
    lessonId = b.lessonId ? String(b.lessonId) : null;
  if (req.params.action === 'import') return ingest(b, req.authUser!.id);
  if (req.params.action === 'list') {
    const [topics, sets, results, progress, answers] = await Promise.all([
      prisma.grammarTopic.findMany({
        orderBy: { position: 'asc' },
        include: {
          lessons: {
            where: { deleted: false },
            orderBy: { position: 'asc' },
            select: {
              id: true,
              title: true,
              minutes: true,
              published: true,
              position: true,
              topicId: true,
            },
          },
        },
      }),
      prisma.grammarSet.findMany({
        orderBy: { id: 'asc' },
        select: {
          id: true,
          title: true,
          topicId: true,
          lessonId: true,
          source: true,
          seconds: true,
          published: true,
          exam: true,
          _count: { select: { items: true } },
        },
      }),
      prisma.grammarAttempt.aggregate({
        where: { submitted: { not: null } },
        _count: true,
        _avg: { score: true },
      }),
      prisma.grammarProgress.count({ where: { theory: true, practice: true } }),
      prisma.grammarReview.aggregate({ _sum: { attempts: true, wrong: true } }),
    ]);
    return { topics, sets, results, progress, answers: answers._sum };
  }
  if (req.params.action === 'bank') {
    const ocrIssues: Prisma.GrammarQuestionWhereInput = {
      NOT: { revision: { bodyJson: { contains: '"method":"manual"' } } },
      OR: [
        { ocr: true },
        ...['"keyConflict":true', '"mode":"needs_review"', '"questionFormatNeedsReview":true', '"manual_blank_alignment"', '"blank_marker_may_be_missing"',
          '"option_labels_incomplete_or_ambiguous"', '"duplicate_option_text"', '"option_text_needs_review"',
          '"ai_ocr_answer_disagreement"', '"ai_format_repair_needs_review"'].map(contains => ({
          revision: { bodyJson: { contains } },
        })),
      ],
    };
    const where: Prisma.GrammarQuestionWhereInput = {
      ...(topicId ? { topicId } : {}),
      ...(lessonId ? { lessonId } : {}),
      AND: [
        ...(b.search ? [{ OR: [
          { id: { contains: String(b.search) } },
          { revision: { bodyJson: { contains: String(b.search) } } },
        ] }] : []),
        ...(b.filter === 'ocr' ? [ocrIssues] : []),
        ...(b.filter === 'format' ? [{revision: {bodyJson:{contains:'"mode":"needs_review"'}}}] : []),
        ...(b.filter === 'review' ? [{ OR: [
          { approved: false }, { missing: true }, { revision: { bodyJson: { contains: '"requiresReview":true' } } },
          ocrIssues,
        ] }] : []),
      ],
      ...(b.filter === 'ai'
        ? { revision: { bodyJson: { contains: '"analysis":' } } }
        : b.filter === 'missing'
        ? { missing: true }
        : b.filter === 'duplicate'
            ? { duplicate: true }
            : b.filter === 'source'
              ? { source: true, approved: false }
              : b.filter === 'authored'
                ? { source: false }
                : b.filter === 'published'
                  ? { published: true }
                  : {}),
    };
    const [total, rows] = await Promise.all([
      prisma.grammarQuestion.count({ where }),
      prisma.grammarQuestion.findMany({
        where,
        orderBy: { id: 'asc' },
        take: 20,
        skip: Math.max(0, Number(b.page) || 0) * 20,
        include: { revision: true },
      }),
    ]);
    return { total, rows: rows.map(({ revision, ...q }) => ({ ...q, card: read({ revision }) })) };
  }
  if (req.params.action === 'source-queue') return sourceQueue();
  if (req.params.action === 'answer-stats') return answerStats();
  if (req.params.action === 'keys') return examKeys(prisma, id);
  if (req.params.action === 'detail') {
    if (b.kind === 'lesson') return prisma.grammarLesson.findUniqueOrThrow({ where: { id } });
    if (b.kind === 'source') return prisma.grammarSource.findUniqueOrThrow({ where: { id } });
    return prisma.grammarSet.findUniqueOrThrow({
      where: { id },
      include: { items: { orderBy: { position: 'asc' } } },
    });
  }
  check(!upload?.busy, 'Hãy chờ nhập xong.');
  if (req.params.action === 'activate-exams') return activateExams(b, req.authUser!.id);
  if (req.params.action === 'approve-keys') return approveKeys(id, b, req.authUser!.id);
  if (req.params.action === 'publish') {
    check(b.confirm === true, 'Cần xác nhận kiểm duyệt.');
    return prisma.$transaction(async (tx) => {
      const qs = await tx.grammarQuestion.findMany({
        where: { source: false, hash: { not: null }, duplicate: false },
        include: { revision: true },
      });
      const safe = qs.filter((q) => authored(read(q))).map((q) => q.id);
      await tx.grammarTopic.updateMany({ where: { hash: { not: null } }, data: { published: true } });
      await tx.grammarLesson.updateMany({
        where: { hash: { not: null }, deleted: false },
        data: { published: true },
      });
      const questions = await tx.grammarQuestion.updateMany({
        where: { id: { in: safe } },
        data: { approved: true, published: true },
      });
      const sets = await tx.grammarSet.updateMany({
        where: {
          source: false,
          hash: { not: null },
          OR: [{ exam: false }, { seconds: { gt: 0 } }],
          items: { some: {}, every: { question: { ...visibleQuestion, source: false } } },
        },
        data: { published: true },
      });
      return { questions: questions.count, sets: sets.count };
    });
  }
  if (req.params.action === 'topic') {
    const data = { title: title(b.title), position: integer(b.position), published };
    return id
      ? prisma.grammarTopic.update({ where: { id }, data })
      : prisma.grammarTopic.create({ data: { ...data, id: randomUUID() } });
  }
  if (req.params.action === 'delete') {
    return prisma.grammarLesson.update({ where: { id }, data: { deleted: true, published: false } });
  }
  check(await prisma.grammarTopic.count({ where: { id: topicId } }), 'Chọn chuyên đề.');
  if (req.params.action === 'lesson') {
    validateTheory(b.theory);
    const data = {
      title: title(b.title),
      position: integer(b.position),
      theoryJson: JSON.stringify(b.theory),
      minutes: integer(b.minutes),
      published,
    };
    return id
      ? prisma.grammarLesson.update({ where: { id, topicId }, data })
      : prisma.grammarLesson.create({ data: { ...data, topicId, id: randomUUID() } });
  }
  if (lessonId)
    check(
      await prisma.grammarLesson.count({ where: { id: lessonId, topicId, deleted: false } }),
      'Sai bài học.',
    );
  if (req.params.action === 'question') {
    const old = id
      ? await prisma.grammarQuestion.findUniqueOrThrow({ where: { id }, include: { revision: true } })
      : null;
    check(!old || !b.revisionId || b.revisionId === old.revisionId, 'Câu hỏi đã thay đổi. Hãy tải lại.');
    if (old && (old.topicId !== topicId || old.lessonId !== lessonId)) {
      check(!await prisma.grammarItem.count({ where: { questionId: id } }),
        'Không thể chuyển bài cho câu đang nằm trong bộ luyện hoặc đề thi.');
    }
    const source = old?.source || false;
    const previous = old && read(old);
    const type = String(b.type),
      choice = type === 'single_choice';
    const options =
      choice || type === 'unclassified'
        ? b.options.map((text: string, i: number) => ({ id: previous?.options[i]?.id ?? 'o' + (i + 1), text: title(text) }))
        : [];
    const answer = {
      ...(old ? read(old).answer : {}),
      correctOptionIds: choice && b.key ? [String(b.key)] : [],
      acceptedAnswers: choice
        ? []
        : String(b.key || '')
            .split('|')
            .map((s) => s.trim())
            .filter(Boolean),
      status: b.key ? (b.confirm === true && (!source || b.complete === true) ? 'verified' : 'pending') : 'missing',
    };
    const approved = b.confirm === true && (!source || b.complete === true);
    const displayOnly = source && approved && b.displayOnly === true;
    if (displayOnly) {
      check(!b.key && !old?.approved && !read(old!).answer.correctOptionIds.length &&
        !read(old!).answer.acceptedAnswers.length && !read(old!).pendingAnswer &&
        ((choice && options.length >= 2) || ['fill_in','rewrite','verb','correction'].includes(type)),
        'Cần xử lý xung đột, giữ đáp án đã có và kiểm tra định dạng trước khi duyệt nội dung.');
      answer.status = 'display_only';
    }
    const display = previous?.questionDisplay;
    const custom = b.manualFeedback;
    if (custom) check(Array.isArray(custom.analysisSteps) && Array.isArray(custom.reasons),
      'Sai định dạng phần giải thích.');
    const card = {
      ...(old ? read(old) : { origin: 'authored', sourceOccurrences: [] }),
      ...(old && read(old).pendingAnswer && approved ? {pendingAnswer: undefined} : {}),
      stem: title(b.stem),
      ...(display ? {
        questionDisplay: {
          ...display,
          stem: title(b.stem),
          targetWord: String(b.targetWord ?? display.targetWord ?? '').trim() || undefined,
          instruction: String(b.instruction ?? display.instruction).trim(),
          mode: approved && display.mode === 'needs_review' ? 'text' as const : display.mode,
          requiresReview: !approved,
          attemptGate: approved ? 'existing_approval_required' : 'requires_editorial_approval',
        },
        solutionFeedback: undefined,
        fillPatterns: type === 'fill_in' && b.stem === display.stem &&
          JSON.stringify(answer.acceptedAnswers) === JSON.stringify((previous.answer.aiKey ?? previous.answer).acceptedAnswers)
          ? previous.fillPatterns : undefined,
        translation: String(b.translation || '').trim() || null,
        manualFeedback: custom ? {
          sentence: String(custom.sentence || '').trim(),
          analysisSteps: custom.analysisSteps.map((step: any) => ({ label: title(step.label), value: title(step.value) })),
          reasons: custom.reasons.map((reason: string) => String(reason).trim()),
        } : undefined,
      } : {}),
      options,
      type,
      answer,
      explanation: String(b.explanation || '').trim(),
      review: {
        method: displayOnly ? 'display_only' as const : 'manual' as const,
        reviewerId: req.authUser!.id,
        reviewedAt: new Date().toISOString(),
        previousRevisionId: old?.revisionId ?? null,
      },
      topicId,
      lessonId,
      rightsStatus: source ? (approved ? 'confirmed' : 'unconfirmed') : 'original_content',
      status: approved ? 'reviewed' : 'needs_review',
      reviewFlags: approved ? [] : old ? read(old).reviewFlags : [],
    };
    check(
      (new Set(options.map((o: { id:string }) => o.id)).size === options.length) &&
      (!approved || displayOnly || canGrade(card)) && (!published || approved),
      'Kiểm tra dạng câu, phương án, đáp án, lời giải và xác nhận quyền sử dụng.',
    );
    const revisionId = digest(card);
    return prisma.$transaction(async (tx) => {
      await tx.grammarRevision.upsert({
        where: { id: revisionId },
        create: { id: revisionId, bodyJson: JSON.stringify(card) },
        update: {},
      });
      const data = {
        topicId,
        lessonId,
        revisionId,
        published,
        ...(old && approved ? { ocr: false } : {}),
        approved: approved && (displayOnly || canGrade(card)),
        missing: !answer.correctOptionIds.length && !answer.acceptedAnswers.length,
      };
      return old
        ? tx.grammarQuestion.update({ where: { id, revisionId: old.revisionId }, data })
        : tx.grammarQuestion.create({
            data: { ...data, id: randomUUID(), source: false, ocr: false, duplicate: false },
          });
    });
  }
  if (req.params.action === 'random') {
    return sample([topicId], lessonId || undefined, 'random', integer(b.count, 200));
  }
  check(req.params.action === 'set', 'Thao tác không hợp lệ.');
  const old = id
    ? await prisma.grammarSet.findUniqueOrThrow({
        where: { id },
        include: { items: { orderBy: { position: 'asc' } } },
      })
    : null;
  const exam = old?.exam ?? b.exam === true;
  const ids: string[] = b.ids;
  check(
    Array.isArray(ids) &&
      ids.length &&
      new Set(ids).size === ids.length &&
      ids.every((x) => typeof x === 'string'),
    'Chọn các ID khác nhau.',
  );
  const fixed = old?.hash && (old.exam || JSON.parse(old.metadataJson || '{}').scope);
  if (old && fixed) {
    check(old.topicId === topicId && old.lessonId === lessonId, 'Không thể đổi phạm vi đề gốc.');
    const { itemCount } = JSON.parse(old.metadataJson || '{}');
    check(
      (!itemCount || itemCount === ids.length) &&
      ids.length === old.items.length && old.items.every((item, i) => item.questionId === ids[i]),
      'Phải giữ đủ câu và đúng thứ tự đề gốc.',
    );
  }
  check(
    !published || !old?.source || (b.confirm === true && b.complete === true),
    'Cần duyệt đủ đề nguồn và xác nhận quyền.',
  );
  const questions = await prisma.grammarQuestion.findMany({
    where: { ...(published ? examQuestion : {}), id: { in: ids } },
    select: { topicId: true, lessonId: true },
  });
  const scope = JSON.parse(old?.metadataJson || '{}').scope;
  check(questions.length === ids.length && questions.every(q => inScope({ id, topicId, lessonId }, q, scope)),
    'Có câu sai chuyên đề, sai bài học hoặc chưa công khai.');
  const data = {
    topicId,
    lessonId,
    title: title(b.title),
    published,
    seconds: exam && (published || b.seconds) ? integer(b.seconds, 86400) : null,
  };
  const items = ids.map((questionId, i) => ({ position: i + 1, questionId, points: 1 }));
  return prisma.$transaction(async (tx) => {
    if (fixed) return tx.grammarSet.update({ where: { id }, data });
    if (old) {
      await tx.grammarItem.deleteMany({ where: { setId: id } });
      return tx.grammarSet.update({ where: { id }, data: { ...data, items: { create: items } } });
    }
    return tx.grammarSet.create({
      data: { ...data, id: randomUUID(), exam, source: false, items: { create: items } },
    });
  });
}
