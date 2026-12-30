import { GrammarAttempt, Prisma } from '@prisma/client';
import { examPercent } from '../lib/englishGrading';
import { prisma } from '../lib/prisma';
import { solutionFor } from './solution';
import { inScope } from './v5';
import { Card, check, read, examQuestion, examResult, optionOrder, prompt, shuffle, visibleQuestion, visibleSet } from './content';

type Tx = Prisma.TransactionClient;
type Item = { id: string; revisionId: string; points: number; originalId?: string; order: string[] };
const intervals = [1, 3, 7, 14];
export function schedule(old: { stage: number; due: Date | null } | null, correct: boolean, now: Date) {
  if (correct && (!old?.due || old.due > now)) return {};
  const stage = correct ? old!.stage + 1 : 0;
  return {
    stage,
    due: stage >= intervals.length ? null : new Date(now.getTime() + intervals[stage] * 86400000),
  };
}
export async function record(tx: Tx, userId: string, questionId: string, value: string, correct: boolean) {
  const key = { userId, questionId };
  const where = { userId_questionId: key };
  const old = await tx.grammarReview.findUnique({ where });
  const wrong = correct ? 0 : 1;
  const data = { ...schedule(old, correct, new Date()), lastAnswer: value };
  await tx.grammarReview.upsert({
    where,
    create: { ...key, ...data, attempts: 1, wrong },
    update: { ...data, attempts: { increment: 1 }, wrong: { increment: wrong } },
  });
}

export async function sample(
  topicIds: string[],
  lessonId: string | undefined,
  mode: string,
  count: number,
  userId?: string,
  setId?: string,
  offset = 0,
) {
  const filter: Prisma.GrammarQuestionWhereInput = { ...(mode === 'all' || setId ? examQuestion : visibleQuestion) };
  if (topicIds.length) filter.topicId = { in: topicIds };
  if (lessonId) {
    const lesson = await prisma.grammarLesson.findUnique({
      where: { id: lessonId }, select: { topicId: true },
    });
    check(lesson && (!topicIds.length || (topicIds.length === 1 && lesson.topicId === topicIds[0])),
      'Bài học không thuộc chuyên đề.');
    topicIds = [lesson.topicId];
    filter.topicId = lesson.topicId;
    filter.lessonId = lessonId;
  }
  if (setId) {
    const set = await prisma.grammarSet.findFirst({
      where: { ...visibleSet, id: setId, exam: false, topicId: topicIds.length ? { in: topicIds } : undefined, lessonId },
      include: { items: { orderBy: { position: 'asc' }, select: {
        questionId: true, question: { select: { topicId: true, lessonId: true } },
      } } },
    });
    check(set && set.items.every(i => inScope(set, i.question)), 'Bộ luyện không thuộc bài học hoặc chưa xuất bản.');
    return { ids: set.items.map(i => i.questionId), available: set.items.length };
  }
  if (['new', 'wrong', 'due', 'star'].includes(mode)) {
    check(userId, 'Hãy đăng nhập để dùng bộ lọc này.');
    filter.reviews =
      mode === 'new'
        ? { none: { userId, attempts: { gt: 0 } } }
        : {
            some: {
              userId,
              ...(mode === 'wrong'
                ? { wrong: { gt: 0 } }
                : mode === 'star'
                  ? { starred: true }
                  : { due: { lte: new Date() } }),
            },
          };
  }
  if (mode === 'all') {
    const [available, page] = await Promise.all([
      prisma.grammarQuestion.count({ where: filter }),
      prisma.grammarQuestion.findMany({
        where: filter,
        select: { id: true },
        orderBy: { id: 'asc' },
        skip: offset,
        take: count,
      }),
    ]);
    return { ids: page.map((x) => x.id), available };
  }
  const rows = await prisma.grammarQuestion.findMany({
    where: filter,
    select: { id: true },
    orderBy: { id: 'asc' },
  });
  shuffle(rows);
  return { ids: rows.slice(offset, offset + count).map((x) => x.id), available: rows.length };
}
async function cardsFor(items: Item[]) {
  const rows = await prisma.grammarRevision.findMany({
    where: { id: { in: items.map((i) => i.revisionId) } },
  });
  return new Map(rows.map((r) => [r.id, JSON.parse(r.bodyJson) as Card]));
}
export async function start(userId: string, setId: string, topicId?: string, lessonId?: string | null) {
  check(!lessonId || !!topicId, 'Thiếu chuyên đề.');
  const active = await prisma.grammarAttempt.findUnique({ where: { activeUser: userId } });
  if (active) {
    if (active.deadline > new Date()) {
      if (topicId) check(await prisma.grammarSet.count({ where: { id: setId, topicId, lessonId } }),
        'Đề không thuộc bài học.');
      check(active.setId === setId, 'Bạn đang làm đề khác. Hãy tiếp tục hoặc nộp đề đang làm trước.');
      return active;
    }
    await finish(active);
  }
  const set = await prisma.grammarSet.findFirst({
    where: { ...visibleSet, id: setId, topicId, lessonId, exam: true },
    include: {
      items: {
        orderBy: { position: 'asc' },
        include: { question: { select: { revisionId: true, revision: true, topicId: true, lessonId: true } } },
      },
    },
  });
  check(set?.seconds, 'Đề chưa được xuất bản hoặc thiếu thời gian thi.');
  const meta = JSON.parse(set.metadataJson || '{}');
  check(!meta.itemCount || meta.itemCount === set.items.length, 'Đề chưa đủ câu theo bản gốc.');
  check(set.items.every((i, n) => i.position === n + 1 && inScope(set, i.question, meta.scope) &&
    (!meta.scope || meta.answerIndex?.[n]?.questionId === i.questionId)), 'Câu hỏi không khớp đề gốc.');
  const items = set.items.map((i) => {
    const order = optionOrder(
      JSON.parse(i.question.revision.bodyJson),
      meta.answerIndex?.[i.position - 1]?.questionId,
    );
    return {
      id: i.questionId,
      originalId: meta.answerIndex?.[i.position - 1]?.questionId,
      points: i.points,
      revisionId: i.question.revisionId,
      order,
    };
  });
  return prisma.grammarAttempt.create({
    data: {
      userId,
      activeUser: userId,
      setId,
      title: set.title,
      itemsJson: JSON.stringify(items),
      deadline: new Date(Date.now() + set.seconds * 1000),
      flagsJson: '[]',
      answersJson: '{}',
    },
  });
}
export function draft(attempt: GrammarAttempt, body: any) {
  const items: Item[] = JSON.parse(attempt.itemsJson);
  const answers: Record<string, string> = {};
  const flags: string[] = [];
  for (const item of items) {
    const value = body.answers?.[item.id];
    if (typeof value === 'string') answers[item.id] = value.slice(0, 1000);
    if (Array.isArray(body.flags) && body.flags.includes(item.id)) flags.push(item.id);
  }
  return { answersJson: JSON.stringify(answers), flagsJson: JSON.stringify(flags) };
}
export async function finish(attempt: GrammarAttempt, body?: any) {
  if (attempt.submitted) return attempt;
  const items: Item[] = JSON.parse(attempt.itemsJson);
  const cards = await cardsFor(items);
  await prisma.$transaction(
    async (tx) => {
      const now = new Date();
      if (!body && now < attempt.deadline) return;
      // Claim exactly once and read the last committed autosave under the same lock.
      const claim = await tx.grammarAttempt.updateMany({
        where: { id: attempt.id, submitted: null },
        data: {
          activeUser: null,
          submitted: now,
          ...(body && now < attempt.deadline ? draft(attempt, body) : {}),
        },
      });
      if (!claim.count) return;
      const row = await tx.grammarAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
      const answers = JSON.parse(row.answersJson);
      let total = 0,
        earned = 0;
      for (const item of items) {
        const value = answers[item.id] || '';
        const { correct } = examResult(cards.get(item.revisionId)!, value, item.originalId);
        if (correct === null) continue;
        total += item.points;
        if (correct) earned += item.points;
        await record(tx, row.userId, item.id, value, correct);
      }
      await tx.grammarAttempt.update({
        where: { id: row.id },
        data: { score: total > 0 ? examPercent(earned, total) : null },
      });
    },
    { timeout: 30000 },
  );
  return prisma.grammarAttempt.findUniqueOrThrow({ where: { id: attempt.id } });
}
// Only supplement explanations for submitted pre-V7 attempts with an identical question and key.
// Scores, question text, option order and answer keys always come from the saved attempt.
async function legacySolutions(items: Item[], cards: Map<string, Card>) {
  const legacy = items.filter(i => !cards.get(i.revisionId)?.solutionFeedback);
  const supplemental = new Map<string, Card>();
  if (!legacy.length) return supplemental;
  const rows = await prisma.grammarQuestion.findMany({
    where: { ...examQuestion, id: { in: legacy.map(i => i.id) } }, include: { revision: true },
  });
  const current = new Map(rows.map(r => [r.id, read(r)]));
  const identity = (c: Card) => JSON.stringify([c.type, c.stem, c.options, c.answer.status,
    c.answer.correctOptionIds, c.answer.acceptedAnswers, c.answer.aiKey,
    examResult(c, '').key]);
  for (const item of legacy) {
    const pinned = cards.get(item.revisionId)!;
    const latest = current.get(item.id);
    if (latest?.solutionFeedback && !pinned.aliases && !latest.aliases && identity(pinned) === identity(latest))
      supplemental.set(item.id, latest);
  }
  return supplemental;
}
export async function view(attempt: GrammarAttempt) {
  const { id, title, deadline, submitted, score } = attempt;
  const items: Item[] = JSON.parse(attempt.itemsJson);
  const cards = await cardsFor(items);
  const answers = JSON.parse(attempt.answersJson);
  const supplements = submitted ? await legacySolutions(items, cards) : undefined;
  const questions = items.map((item) => {
    const c = cards.get(item.revisionId)!;
    const value = answers[item.id] || '';
    const result = submitted ? examResult(c, value, item.originalId) : undefined;
    const supplement = supplements?.get(item.id);
    if (result && supplement) Object.assign(result, solutionFor(supplement, value, result.correct, item.order));
    const q = prompt(item.id, c);
    q.options.sort((a, b) => item.order.indexOf(a.id) - item.order.indexOf(b.id));
    return {
      ...q,
      points: item.points,
      ...(result ? { result } : {}),
    };
  });
  return {
    id,
    setId: attempt.setId,
    title,
    deadline,
    submitted,
    score,
    answers,
    flags: JSON.parse(attempt.flagsJson),
    questions,
    now: Date.now(),
  };
}
export async function noExam(userId?: string) {
  if (!userId) return;
  const a = await prisma.grammarAttempt.findUnique({ where: { activeUser: userId } });
  if (a && a.deadline <= new Date()) await finish(a);
  else check(!a, 'Hãy nộp bài thi đang làm trước khi xem lời giải hoặc luyện tập.');
}
let busy = false;
export async function expire() {
  if (busy) return;
  busy = true;
  try {
    const rows = await prisma.grammarAttempt.findMany({
      where: { submitted: null, deadline: { lte: new Date() } },
      take: 20,
      orderBy: { deadline: 'asc' },
    });
    for (const a of rows) await finish(a);
  } finally {
    busy = false;
  }
}
