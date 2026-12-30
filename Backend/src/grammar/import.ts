import Ajv from 'ajv/dist/2020';
import schema from '../lib/grammarSchema';
import schemaV4 from '../lib/grammarSchemaV4';
import { preparePatches, applyPatches, patchPlan, Patch } from './patch';
import { prisma } from '../lib/prisma';
import { Card, check, digest, validateTheory, canGrade } from './content';
import { hasSolution, lessonNote, notesFor } from './solution';
import { fillPatterns } from './fill';
import { validateDisplay, validateCoverage } from './display';
import { catalogueIndex } from './catalogue';
import { validateV5, validateAnswer, inScope } from './v5';
import { previewReplacement, replaceContent } from './replace';

const validV3 = new Ajv({ strict: false }).compile(schema);
const validV4 = new Ajv({ strict: false }).compile(schemaV4);
const schemaV5 = { ...schemaV4, properties: { ...schemaV4.properties, packageVersion: { const: '5.0.0' } } };
const validV5 = new Ajv({ strict: false }).compile(schemaV5);
const schemaV6 = { ...schemaV4, properties: { ...schemaV4.properties, packageVersion: { const: '6.0.0' } } };
const validV6 = new Ajv({ strict: false }).compile(schemaV6);
const schemaV7 = { ...schemaV4, properties: { ...schemaV4.properties, packageVersion: { const: '7.0.0' } } };
const schemaV8 = { ...schemaV4, properties: { ...schemaV4.properties, packageVersion: { const: '8.0.0' } } };
const schemaV9 = { ...schemaV4, properties: { ...schemaV4.properties, packageVersion: { const: '9.0.0' } } };
const validV9 = new Ajv({ strict: false }).compile(schemaV9);
const validV8 = new Ajv({ strict: false }).compile(schemaV8);
const validV7 = new Ajv({ strict: false }).compile(schemaV7);
type Row = Record<string, any>;
type Table = 'grammarSource' | 'grammarTopic' | 'grammarLesson' | 'grammarQuestion' | 'grammarSet';
const tables: Table[] = ['grammarTopic', 'grammarLesson', 'grammarSource', 'grammarQuestion', 'grammarSet'];
const idPattern = /^[\w-]{1,150}$/;
function index(rows: Row[]) {
  const map = new Map<string, Row>();
  for (const row of rows) {
    check(
      idPattern.test(row.id) && !Object.hasOwnProperty.call(Object.prototype, row.id) && !map.has(row.id),
      'ID trùng hoặc không hợp lệ: ' + row.id,
    );
    map.set(row.id, row);
  }
  return map;
}
function refs(map: Map<string, Row>, ids: string[], parent?: string, field = 'topicId') {
  check(Array.isArray(ids), 'Thiếu danh sách ID');
  for (const id of ids)
    check(map.has(id) && (!parent || map.get(id)![field] === parent), 'Liên kết sai: ' + id);
}
export function adapt(data: any, answerOnly = false, reviewerId = 'grammar-import') {
  const v9 = data?.packageVersion === '9.0.0';
  const v8 = v9 || data?.packageVersion === '8.0.0';
  const v7 = v8 || data?.packageVersion === '7.0.0';
  const autoPublish = v7 || data?.packageVersion === '6.0.0';
  const replace = autoPublish || data?.packageVersion === '5.0.0';
  const v4 = data?.packageVersion === '4.0.0';
  check(!answerOnly || v4,'Cập nhật đáp án cần tệp V4.');
  const valid = v9 ? validV9 : v8 ? validV8 : v7 ? validV7 : autoPublish ? validV6 : replace ? validV5 : v4 ? validV4 : validV3;
  check(Boolean(valid(data)), 'Sai cấu trúc JSON: ' + JSON.stringify(valid.errors?.[0]));
  check(
    (replace || v4 || data.packageVersion === '3.0.0') && Array.isArray(data.answerKeysByExam) &&
      digest(data.validationSchema ?? null) === digest(v9 ? schemaV9 : v8 ? schemaV8 : v7 ? schemaV7 : autoPublish ? schemaV6 : replace ? schemaV5 : v4 ? schemaV4 : schema),
    'Hãy chọn gói ALL_IN_ONE_V9.json kèm schema và bảng đáp án.',
  );
  if (replace) validateV5(data);
  const catalogue = autoPublish ? catalogueIndex(data) : undefined;
  if (v7) check(data.solutionFeedbackPolicy?.version === (v8 ? 2 : 1) && data.solutionFeedbackPolicy.renderAfterSubmitOnly === true,
    'Thiếu cấu hình lời giải.');
  const topics = index(data.topics),
    lessons = index(data.lessons),
    sources = index(data.sourceFiles);
  const sets = index([...data.practiceSets, ...data.exams]);
  const raw = index(data.questions);
  let proposals = 0, conflicts = 0;
  for (const q of raw.values()) {
    if (v8) validateDisplay(q, v9);
    if (replace) validateAnswer(q, v8, v9);
    if (v7) check(hasSolution(q as Card), 'Lời giải chưa đầy đủ hoặc sai liên kết phương án: ' + q.id);
    const { analysis, candidate, status, correctOptionIds, acceptedAnswers } = q.answer;
    check(Boolean(analysis) === (status === 'ai_analyzed_unverified'), 'Sai trạng thái AI: ' + q.id);
    if (!analysis) continue;
    if (v4 || replace) {
      proposals++;
      if (analysis.agreesWithOcrCandidate === false || (v9 && q.type === 'single_choice' && candidate &&
          candidate.proposedOptionId !== analysis.proposedOptionId)) conflicts++;
      continue;
    }
    const option = q.options.find((o: Row) => o.id === analysis.proposedOptionId);
    const agrees = candidate ? candidate.proposedOptionId === analysis.proposedOptionId : null;
    check(
      option && option.text === analysis.optionText && option.sourceLabel === analysis.proposedLabel &&
      analysis.requiresAdminApproval === true && analysis.useForGrading === false &&
      analysis.agreesWithOcrCandidate === agrees &&
      !correctOptionIds.length && !acceptedAnswers.length && q.origin === 'source_extract',
      'Đề xuất AI không hợp lệ: ' + q.id,
    );
    proposals++;
    if (agrees === false) conflicts++;
  }
  // The derived index locates the original entry (including aliases). It never supplies a grading key.
  const keys = new Map<string, Row[]>();
  const statusCounts: Record<string, number> = {};
  for (const group of data.answerKeysByExam) {
    const exam = sets.get(group.examId);
    check(
      exam?.items &&
        !keys.has(group.examId) &&
        group.entries.length === exam.items.length &&
        exam.itemCount === exam.items.length,
      'Sai số câu hoặc trùng bảng đáp án: ' + group.examId,
    );
    for (const [i, entry] of group.entries.entries()) {
      const item = exam.items[i],
        q = raw.get(entry.questionId);
      check(
        item.position === i + 1 &&
          entry.position === item.position &&
          entry.questionId === item.questionId &&
          q &&
          entry.status === q.answer.status,
        'Đáp án không khớp câu ' + (i + 1) + ' của ' + group.examId,
      );
      if (v8) check(digest([entry.correctOptionIds, entry.acceptedAnswers]) ===
        digest([q.answer.correctOptionIds, q.answer.acceptedAnswers]), 'Bảng khóa không khớp: ' + q.id);
      // V7 keeps the previous explanation in the derived AI index.
      if (v7) check(entry.solutionFeedbackRef === q.id && entry.explanation === q.answer.explanation &&
        (!q.answer.analysis || q.answer.analysis.explanation === entry.explanation),
        'Chỉ mục lời giải không khớp câu ' + q.id);
      const indexedAnalysis = v7 && entry.aiAnalysis
        ? { ...entry.aiAnalysis, explanation: q.answer.analysis?.explanation } : entry.aiAnalysis;
      check(digest(indexedAnalysis ?? null) === digest(q.answer.analysis ?? null),
        'Phân tích AI không khớp câu ' + q.id);
      if (replace) check(digest([entry.displayAnswer, entry.aiKey]) === digest([q.answer.displayAnswer, q.answer.aiKey]),
        'Bảng đáp án khác câu ' + q.id);
      if (entry.status === 'source_candidate_unverified' || q.answer.candidate) {
        const candidate = q.answer.candidate;
        check(
          candidate &&
            (v8 ? Number.isInteger(candidate.page) && candidate.page > 0 &&
              !entry.proposedOptionId && !entry.evidenceSourceId && !entry.evidencePage :
              candidate.proposedOptionId === entry.proposedOptionId &&
              candidate.sourceId === entry.evidenceSourceId &&
              candidate.page === entry.evidencePage) &&
            !q.answer.correctOptionIds.length &&
            !q.answer.acceptedAnswers.length &&
            (q.options.some((o: Row) => o.id === candidate.proposedOptionId) ||
              // V9 retains historical OCR evidence after converting some items to text entry.
              (v9 && q.type === 'fill_in' && !q.options.length && !q.answer.analysis?.proposedOptionId &&
                q.answer.aiKey?.acceptedAnswers.length && candidate.optionText?.trim())),
          'Gợi ý OCR không hợp lệ: ' + q.id,
        );
        refs(sources, [candidate.sourceId]);
      }
      statusCounts[entry.status] = (statusCounts[entry.status] || 0) + 1;
    }
    keys.set(group.examId, group.entries);
  }
  check(
    keys.size === data.exams.length && data.exams.every((e: Row) => keys.has(e.id)),
    'Thiếu bảng đáp án theo đề.',
  );
  const patchMap = v4 ? preparePatches(data, raw) : new Map<string,Patch>();
  check(!v4 || proposals === patchMap.size, 'Thiếu mục cập nhật đáp án V4.');
  index(data.duplicateCandidates);
  refs(topics, data.course.topicIds);
  check(topics.size === data.course.topicIds.length, 'Thiếu chuyên đề trong course.topicIds');
  for (const t of topics.values()) {
    refs(lessons, t.lessonIds, t.id);
    refs(sets, [...t.practiceSetIds, ...t.examIds], t.id);
  }
  for (const l of lessons.values()) {
    refs(topics, [l.topicId]);
    refs(sets, [...(l.examIds || []), ...(l.practiceSetIds || [])], l.id, 'lessonId');
    validateTheory(l.theory);
    check(
      [
        'formula',
        'rules',
        'usage',
        'structure_details',
        'example',
        'comparison',
        'mistake',
        'exam_method',
      ].every((id) => l.theory.sections.some((s: Row) => s.id === id)),
      'Thiếu mục lý thuyết V3: ' + l.id,
    );
  }
  for (const s of sources.values()) {
    refs(topics, [s.topicId]);
    refs(sources, [s.canonicalFileId, ...(s.pairedCandidateIds || [])]);
    if (s.suggestedLessonId) refs(lessons, [s.suggestedLessonId]);
  }
  for (const d of data.duplicateCandidates) refs(raw, d.questionIds);
  const rows: Record<Table, Row[]> = {
    grammarTopic: [],
    grammarLesson: [],
    grammarQuestion: [],
    grammarSource: [],
    grammarSet: [],
  };
  const add = (table: Table, row: Row) => rows[table].push({ ...row, hash: digest(row) });
  for (const t of topics.values())
    add('grammarTopic', { id: t.id, title: t.title, position: t.order, published: autoPublish });
  for (const l of lessons.values())
    add('grammarLesson', {
      id: l.id,
      title: l.title,
      topicId: l.topicId,
      position: l.order,
      minutes: l.estimatedMinutes || 7,
      theoryJson: JSON.stringify(l.theory),
      published: autoPublish,
      deleted: false,
    });
  for (const s of sources.values()) add('grammarSource', { id: s.id, metadataJson: JSON.stringify(s) });
  const canonical = new Map<string, string>(),
    ids = new Map<string, string>(),
    cards = new Map<string, Card>();
  const candidates = new Map<string, string>();
  for (const g of data.duplicateCandidates) for (const id of g.questionIds) candidates.set(id, g.id);
  function link(q: Row) {
    refs(topics, [q.topicId]);
    if (q.lessonId != null) refs(lessons, [q.lessonId], q.topicId);
  }
  for (const q of [...raw.values()].sort((a, b) => a.id.localeCompare(b.id))) {
    link(q);
    refs(sources, [
      ...q.sourceOccurrences.map((o: Row) => o.sourceId),
      ...(q.answer.evidenceSourceIds || []),
    ]);
    const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();
    const key = digest([q.origin, norm(q.stem), q.options.map((o: Row) => norm(o.text)).sort()]);
    // Replacement keeps distinct source IDs, even when the text or options coincide.
    const first = replace ? undefined : canonical.get(key);
    ids.set(q.id, first || q.id);
    const patch = patchMap.get(q.id);
    if (patch) patch.canonicalId = first || q.id;
    if (first) {
      const c = cards.get(first)!;
      (c.aliases ??= []).push({
        id: q.id,
        lessonId: q.lessonId,
        topicId: q.topicId,
        optionOrder: q.options.map((o: Row) => c.options.find((x) => norm(x.text) === norm(o.text))?.id),
        answer: q.answer,
        reviewFlags: q.reviewFlags,
        sourceOccurrences: q.sourceOccurrences,
      });
      c.sourceOccurrences.push(...q.sourceOccurrences);
      c.reviewFlags = [...new Set([...c.reviewFlags, ...q.reviewFlags, 'duplicate'])];
      continue;
    }
    canonical.set(key, q.id);
    cards.set(q.id, {
      ...q,
      duplicateGroup: candidates.get(q.id),
      sourceOccurrences: [...q.sourceOccurrences],
    } as unknown as Card);
  }
  const revisions: Row[] = [];
  const notes = new Map([...lessons].map(([id, l]) => [id, lessonNote(l)]));
  const reviewedAt = new Date().toISOString();
  for (const [id, card] of cards) {
    const q = raw.get(id)!;
    // Publish only after validation. Keep the original answer and provenance intact.
    if (autoPublish && q.origin === 'source_extract') {
      card.status = 'reviewed';
      card.review = { method: 'auto_import', reviewerId, reviewedAt, previousRevisionId: null };
      // Pin OCR disagreement to the imported revision, including V9 entries with a null agreement flag.
      if (v9 && q.type === 'single_choice' && q.answer.candidate &&
          q.answer.candidate.proposedOptionId !== q.answer.analysis?.proposedOptionId)
        card.review.keyConflict = true;
    }
    if (v7) {
      card.lessonNotes = notesFor(card.solutionFeedback!.ruleTitle, q.lessonId, topics.get(q.topicId)!.lessonIds, notes);
    }
    if (v9 && card.type === 'fill_in') card.fillPatterns = fillPatterns(card);
    const revisionId = digest(card);
    revisions.push({ id: revisionId, bodyJson: JSON.stringify(card) });
    add('grammarQuestion', {
      id,
      topicId: q.topicId,
      lessonId: q.lessonId,
      source: q.origin !== 'authored' || q.sourceOccurrences.length > 0,
      missing: autoPublish ? !canGrade(card) : !card.answer.acceptedAnswers.length && !card.answer.correctOptionIds.length,
      duplicate: !!card.aliases || candidates.has(id),
      ocr: card.sourceOccurrences.some((o) => o.extractionMethod?.includes('ocr')),
      revisionId,
      approved: autoPublish,
      published: autoPublish,
    });
  }
  const items: Row[] = [];
  for (const set of sets.values()) {
    link(set);
    if (set.sourceFileId) refs(sources, [set.sourceFileId, ...(set.candidateEvidenceSourceIds || [])]);
    const { items: examItems, questionIds, ...metadata } = set;
    const list: Row[] =
      examItems ||
      questionIds.map((questionId: string, i: number) => ({ questionId, position: i + 1, points: 1 }));
    check(list.length > 0, 'Bộ đề trống: ' + set.id);
    if (replace) for (const item of list) {
      const question = raw.get(item.questionId);
      check(question && inScope(set, question, set.scope), 'Câu sai phạm vi: ' + set.id + ' / ' + item.questionId);
    }
    if (examItems) {
      delete metadata.catalogue;
      if (catalogue) metadata.catalogue = catalogue.get(set.id);
      metadata.answerIndex = keys
        .get(set.id)!
        .map(({ questionId, position, status }) => ({ questionId, position, status }));
      metadata.evidenceAudit =
        data.answerEvidenceAudit?.filter((audit: Row) => audit.examId === set.id) ?? [];
    }
    const links = list.map((item) => ({
      setId: set.id,
      questionId: ids.get(item.questionId),
      points: item.points,
      position: item.position,
    }));
    check(
      links.every((x) => x.questionId) && new Set(links.map((x) => x.questionId)).size === links.length,
      'Câu trùng hoặc không tồn tại trong ' + set.id,
    );
    items.push(...links);
    const row = {
      id: set.id,
      topicId: set.topicId,
      lessonId: set.lessonId ?? null,
      title: set.title,
      exam: !!examItems,
      seconds: set.durationSeconds ?? (autoPublish && examItems ? list.length * 60 : null),
      source: set.origin !== 'authored' || set.status !== 'ready_for_review' || !!set.sourceFileId,
      metadataJson: JSON.stringify(metadata),
      published: autoPublish,
    };
    rows.grammarSet.push({ ...row, hash: digest([row, links]) });
  }
  if (v8) validateCoverage(data, items);
  return {
    replace,
    answerOnly,
    patches: [...patchMap.values()],
    rows,
    revisions,
    items,
    summary: {
      topics: topics.size,
      lessons: lessons.size,
      questions: cards.size,
      autoPublished: autoPublish,
      ...(v8 ? {
        multipleAnswers: data.questions.filter((q: Row) => (q.answer.aiKey ?? q.answer).acceptedAnswers.length > 1).length,
        multiBlank: data.questions.filter((q: Row) => (q.questionDisplay.stem.match(/_+/g) || []).length > 1).length,
        images: data.questions.filter((q: Row) => q.questionDisplay.sourceImage).length,
        needsReview: data.questions.filter((q: Row) => q.questionDisplay.mode === 'needs_review').length,
      } : {}),
      solutions: v7 ? cards.size : 0,
      displayAnswers: data.questions.filter((q: Row) => q.answer.displayAnswer?.texts?.length).length,
      aiKeys: data.questions.filter((q: Row) => q.answer.aiKey).length,
      occurrences: raw.size,
      version: data.packageVersion,
      proposals,
      conflicts,
      answerStatus: statusCounts,
      duplicates: raw.size - cards.size,
      missing: rows.grammarQuestion.filter((r) => r.missing).length,
      sources: sources.size,
      exams: data.exams.length,
      sourceExams: data.exams.filter((s: Row) => s.origin === 'source_extract').length,
      quickChecks: data.exams.filter((s: Row) => s.examCategory === 'quick_check').length,
      practice: data.practiceSets.length,
    },
  };
}
export type Plan = ReturnType<typeof adapt>;
export async function inspect(plan: Plan) {
  const existing = new Map<string, string | null>();
  if (plan.replace) return { existing, patches: [], summary: await previewReplacement(plan) };
  for (const name of tables) {
    const rows = await (prisma[name] as any).findMany({ select: { id: true, hash: true } });
    for (const row of rows) existing.set(name + row.id, row.hash);
  }
  let added = 0,
    updated = 0,
    skipped = 0;
  for (const name of tables)
    for (const row of plan.rows[name]) {
      const hash = existing.get(name + row.id);
      if (plan.answerOnly || (name === 'grammarQuestion' && plan.patches.length && hash !== undefined)) skipped++;
      else if (hash === undefined) added++;
      else if (hash === row.hash) skipped++;
      else updated++;
    }
  const patches = plan.patches.filter(p => plan.answerOnly || existing.has('grammarQuestion'+p.canonicalId));
  const { stats } = await patchPlan(prisma, patches);
  return { existing, patches, summary: { ...plan.summary, added, updated, skipped, ...stats } };
}
async function batches(rows: Row[], fn: (batch: Row[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += 100) await fn(rows.slice(i, i + 100));
}
export async function commit(plan: Plan, progress: (n: number) => void) {
  if (plan.replace) return replaceContent(plan, progress);
  const { existing, summary, patches } = await inspect(plan);
  let written = 0;
  const stats = await prisma.$transaction(
    async (tx) => {
      const stats = await applyPatches(tx,patches,progress);
      written = stats.answersUpdated;
      if (plan.answerOnly) return stats;
      for (const name of tables) {
        const db = tx[name] as any;
        const changed = plan.rows[name].filter((r) => existing.get(name + r.id) !== r.hash &&
          !(name === 'grammarQuestion' && plan.patches.length && existing.has(name+r.id)));
        if (!changed.length) continue;
        const inserted = changed.filter((r) => !existing.has(name + r.id));
        const ids = new Set(inserted.map((r) => r.id));
        if (name === 'grammarQuestion') {
          const seen = new Set(
            (await tx.grammarRevision.findMany({ select: { id: true } })).map((r) => r.id),
          );
          await batches(
            plan.revisions.filter((r) => !seen.has(r.id)),
            (batch) => tx.grammarRevision.createMany({ data: batch as any }),
          );
        }
        await batches(
          inserted,
          async (data) => {
            await db.createMany({ data });
            progress((written += data.length));
          },
        );
        // V3 enriches the answer evidence. Keep every existing lineup, manual edit and publication.
        for (const row of changed.filter((r) => existing.has(name + r.id))) {
          let data: Row = { hash: row.hash };
          if (name === 'grammarSet') {
            const current = await tx.grammarSet.findUniqueOrThrow({
              where: { id: row.id }, include: { items: { orderBy: { position: 'asc' } } },
            });
            const links = plan.items.filter((item) => item.setId === row.id);
            if (current.exam || row.exam) {
              check(current.exam === row.exam && current.items.length === links.length &&
                current.items.every((item, i) => item.questionId === links[i].questionId &&
                  item.position === links[i].position && item.points === links[i].points),
                'Danh sách câu khác với đề hiện có. Chưa nhập: ' + row.id);
              data.metadataJson = row.metadataJson;
            }
          } else if (name === 'grammarQuestion') {
            const current = await tx.grammarQuestion.findUniqueOrThrow({ where: { id: row.id } });
            const { hash, ...input } = row;
            // Only replace an untouched imported draft. A reviewer creates a new immutable revision.
            if (!current.approved && !current.published &&
                current.hash === digest({ ...input, revisionId: current.revisionId })) {
              data = row;
            }
          } else if (name === 'grammarSource') {
            data = row;
          }
          await db.update({ where: { id: row.id }, data });
          progress(++written);
        }
        if (name === 'grammarSet' && ids.size) {
          await batches(
            plan.items.filter((r) => ids.has(r.setId)),
            (data) => tx.grammarItem.createMany({ data: data as any }),
          );
        }
      }
      return stats;
    },
    { timeout: 240000 },
  );
  return { ...summary, ...stats, written };
}
export function authored(card: Card) {
  return (
    card.status === 'ready_for_review' &&
    card.rightsStatus === 'original_content' &&
    !card.sourceOccurrences.length &&
    !card.reviewFlags.length &&
    canGrade(card)
  );
}
