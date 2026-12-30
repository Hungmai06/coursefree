import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gzip, gunzip } from 'node:zlib';
import { promisify } from 'node:util';
import type { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { check, digest, examQuestion, visibleSet } from './content';
import type { Plan } from './import';

type Tx = Prisma.TransactionClient;
const content = ['grammarTopic', 'grammarLesson', 'grammarSource', 'grammarRevision',
  'grammarQuestion', 'grammarSet', 'grammarItem'] as const;
const history = ['grammarProgress', 'grammarReview', 'grammarAttempt'] as const;
const tables = [...content, ...history];
type Table = typeof tables[number];
type Rows = Record<Table, Record<string, any>[]>;

function counts(topics: number, lessons: number, questions: number, practice: number,
  exams: number, sources: number, items: number) {
  return { topics, lessons, questions, practice, exams, sources, items,
    total: topics + lessons + questions + practice + exams + sources + items };
}
async function current(tx: Tx) {
  return counts(await tx.grammarTopic.count(), await tx.grammarLesson.count(), await tx.grammarQuestion.count(),
    await tx.grammarSet.count({ where: { exam: false } }), await tx.grammarSet.count({ where: { exam: true } }),
    await tx.grammarSource.count(), await tx.grammarItem.count());
}
function report(plan: Plan, removed: ReturnType<typeof counts>) {
  const s = plan.summary;
  const inserted = counts(s.topics, s.lessons, s.questions, s.practice, s.exams, s.sources, plan.items.length);
  return { ...s, replace: true, removed, inserted, added: inserted.total, skipped: 0, updated: 0 };
}
export async function previewReplacement(plan: Plan) {
  return report(plan, await current(prisma));
}

async function checkStorage(tx: Tx) {
  // Prisma 5 selects the provider at generation time. DATABASE_URL can point to a different local DB.
  const provider = Reflect.get(prisma, '_activeProvider');
  if (provider === 'sqlite') {
    const [settings] = await tx.$queryRaw<{ foreign_keys: bigint }[]>`PRAGMA foreign_keys`;
    check(Number(settings?.foreign_keys) === 1, 'Cần bật kiểm tra khóa ngoại SQLite trước khi thay thế.');
    return;
  }
  check(provider === 'mysql', 'Không xác định được loại cơ sở dữ liệu để thay thế nội dung.');
  const engines = await tx.$queryRaw<{ engine: string }[]>`SELECT ENGINE AS engine FROM information_schema.tables
    WHERE table_schema = DATABASE() AND LOWER(table_name) IN ('grammartopic','grammarlesson','grammarsource',
    'grammarrevision','grammarquestion','grammarset','grammaritem','grammarprogress','grammarreview','grammarattempt')`;
  check(engines.length === tables.length && engines.every(r => r.engine === 'InnoDB'),
    'Thay thế nội dung cần đủ bảng MySQL InnoDB.');
}

// The Grammar* tables belong exclusively to english-grammar-22. No user or English* table is written.
async function snapshot(tx: Tx) {
  await checkStorage(tx);
  const rows = {} as Rows;
  for (const name of tables) rows[name] = await (tx[name] as any).findMany();
  const dir = path.resolve(__dirname, '../../prisma/grammar-backups');
  const backup = 'english-grammar-22-' + Date.now() + '-' + randomUUID() + '.json.gz';
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const file = path.join(dir, backup);
  const bytes = Buffer.from(JSON.stringify(rows));
  await writeFile(file, await promisify(gzip)(bytes), { flag: 'wx', mode: 0o600 });
  check((await promisify(gunzip)(await readFile(file))).equals(bytes), 'Sao lưu chưa hoàn tất.');
  return { rows, backup };
}

function prepare(plan: Plan, old: Rows) {
  const next: Rows = { ...plan.rows, grammarItem: plan.items, grammarRevision: [...plan.revisions],
    grammarProgress: [], grammarReview: [], grammarAttempt: [] };
  const cards = new Map(old.grammarRevision.map(r => [r.id, r]));
  const incoming = new Map(plan.revisions.map(r => [r.id, r]));
  const compatible = new Set<string>();
  // Legacy packages inherit authored publication. V6 publishes all validated content.
  for (const name of ['grammarTopic','grammarLesson','grammarQuestion','grammarSet'] as const) {
    const previous = new Map(old[name].map(r => [r.id, r]));
    next[name] = next[name].map(row => {
      const prior = previous.get(row.id);
      if (!prior || prior.topicId !== row.topicId || prior.lessonId !== row.lessonId) return row;
      if (name === 'grammarQuestion') {
        const before = JSON.parse(cards.get(prior.revisionId)!.bodyJson);
        const after = JSON.parse(incoming.get(row.revisionId)!.bodyJson);
        const prompt = (q: any) => digest([q.stem, q.type, q.options]);
        // V8 and V9 restore OCR blanks and choices at the same source page and question number.
        const restored = ['8.0.0','9.0.0'].includes(plan.summary.version) && prior.source && row.source &&
          before.sourceOccurrences?.length && digest(before.sourceOccurrences) === digest(after.sourceOccurrences);
        if (!restored && prompt(before) !== prompt(after)) return row;
        compatible.add(row.id);
        if (plan.summary.autoPublished) return row;
        const key = (q: any) => digest([q.answer.status, q.answer.correctOptionIds, q.answer.acceptedAnswers, q.explanation]);
        return !row.source && prior.approved && !prior.source && key(before) === key(after)
          ? { ...row, approved: true, published: prior.published } : row;
      }
      if (plan.summary.autoPublished) return row;
      if (!prior.published || prior.title !== row.title || prior.theoryJson !== row.theoryJson) return row;
      if (name === 'grammarSet') {
        if (row.source || prior.source || prior.exam !== row.exam || prior.seconds !== row.seconds) return row;
        const lineup = (items: Rows['grammarItem']) => items.filter(i => i.setId === row.id)
          .sort((a,b) => a.position - b.position).map(i => [i.position, i.questionId, i.points]);
        if (digest(lineup(old.grammarItem)) !== digest(lineup(plan.items))) return row;
      }
      return { ...row, published: true };
    });
  }
  const lessons = new Map(next.grammarLesson.map(l => [l.id, l.topicId]));
  const stable = new Set(old.grammarLesson.filter(l => lessons.get(l.id) === l.topicId).map(l => l.id));
  next.grammarProgress = old.grammarProgress.filter(p => stable.has(p.lessonId));
  next.grammarReview = old.grammarReview.filter(r => compatible.has(r.questionId));
  const exams = new Set(next.grammarSet.filter(s => s.exam).map(s => s.id));
  const pinned = new Set<string>();
  for (const attempt of old.grammarAttempt) {
    const items = JSON.parse(attempt.itemsJson);
    const keep = exams.has(attempt.setId);
    check(attempt.submitted || (keep && items.every((i: any) => compatible.has(i.id))),
      'Có lượt thi đang làm không tương thích. Hãy chờ nộp bài trước khi thay thế.');
    if (!keep) continue; // The complete historical snapshot remains in the backup.
    next.grammarAttempt.push(attempt);
    for (const i of items) pinned.add(i.revisionId);
  }
  for (const id of pinned) {
    const revision = cards.get(id);
    check(revision, 'Thiếu phiên bản câu hỏi của lượt thi cũ.');
    if (!incoming.has(id)) next.grammarRevision.push(revision);
  }
  return next;
}

export async function replaceContent(plan: Plan, progress: (n: number) => void) {
  check(plan.replace && !plan.answerOnly, 'Cần gói thay thế đầy đủ.');
  return prisma.$transaction(async tx => {
    const { rows, backup } = await snapshot(tx);
    const summary = report(plan, await current(tx));
    const next = prepare(plan, rows);
    if (['8.0.0','9.0.0'].includes(plan.summary.version)) {
      for (const table of history) check(next[table].length === rows[table].length,
        'Không thể nối lại đầy đủ lịch sử ' + table + '. Đã dừng trước khi thay thế.');
    }
    // Foreign keys stay enabled. Restore compatible histories under the same transaction.
    for (const name of [...tables].reverse()) {
      const removed = await (tx[name] as any).deleteMany();
      check(removed.count === rows[name].length, 'Dữ liệu vừa thay đổi: ' + name);
    }
    let written = 0;
    for (const name of tables) {
      for (let i = 0; i < next[name].length; i += 100) {
        const data = next[name].slice(i, i + 100);
        const result = await (tx[name] as any).createMany({ data });
        check(result.count === data.length, 'Ghi thiếu dữ liệu: ' + name);
        if (name !== 'grammarRevision' && !history.some(h => h === name)) progress(written += data.length);
      }
      check(await (tx[name] as any).count() === next[name].length, 'Sai số lượng: ' + name);
    }
    check(digest(await current(tx)) === digest(summary.inserted), 'Không đủ dữ liệu sau thay thế.');
    if (plan.summary.autoPublished) {
      check(await tx.grammarQuestion.count({ where: examQuestion }) === plan.summary.questions &&
        await tx.grammarSet.count({ where: visibleSet }) === plan.summary.exams + plan.summary.practice,
        'Có câu hỏi, bộ luyện hoặc đề thi chưa mở. Đã hoàn tác nhập dữ liệu.');
    }
    const restored = Object.fromEntries(history.map(k => [k, next[k].length]));
    const archived = history.reduce((n, k) => n + rows[k].length - next[k].length, 0);
    return { ...summary, backup, restored, archived, written };
  }, { isolationLevel: 'Serializable', maxWait: 15000, timeout: 240000 });
}
