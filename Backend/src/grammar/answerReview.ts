import { Prisma } from '@prisma/client';
import { inScope } from './v5';
import { prisma } from '../lib/prisma';
import { Card, approvedContent, canGrade, check, digest, optionOrder, read, enabledAI } from './content';

// Count the current revisions (including aliases) without sending the bank to the browser.
export async function answerStats() {
  const totals = { official: 0, authored: 0, ai: 0, missing: 0, aiGrading: 0, ocr: 0 };
  const aiIds = new Set<string>();
  const issues = new Set<string>();
  let cursor = '';
  for (;;) {
    const page = await prisma.grammarQuestion.findMany({
      where: { id: { gt: cursor } }, orderBy: { id: 'asc' }, take: 400,
      select: { id: true, approved:true, source:true, revision:true },
    });
    if (!page.length) break;
    for (const row of page) {
      cursor = row.id;
      const c = read(row);
      for (const {id,answer} of [{id:row.id, answer:c.pendingAnswer || c.answer}, ...(c.aliases || [])]) {
        if (answer.analysis) aiIds.add(id);
        if (row.approved && canGrade(c) && !enabledAI(c)) {
          if (row.source) totals.official++;
          else totals.authored++;
        } else if (answer.status === 'author_keyed') totals.authored++;
        else if (answer.status === 'source_sample_verified') totals.official++;
        else if (answer.analysis) totals.ai++;
        else totals.missing++;
        if (enabledAI(c) && canGrade(c)) totals.aiGrading++;
        if (c.questionDisplay?.mode === 'needs_review' || (!row.approved && (answer.proposedFormatRepair || answer.analysis?.questionFormatNeedsReview ||
          answer.analysis?.agreesWithOcrCandidate === false || c.reviewFlags.some(f =>
            ['blank_marker_may_be_missing','option_text_needs_review','duplicate_option_text',
             'option_labels_incomplete_or_ambiguous'].includes(f))))) issues.add(id);
      }
    }
  }
  totals.ocr = issues.size;
  const counts: Record<string, {ai:number; ocr:number}> = {};
  for (const set of await prisma.grammarSet.findMany({select:{id:true,items:{select:{questionId:true}},metadataJson:true}})) {
    const ids: string[] = (JSON.parse(set.metadataJson || '{}').answerIndex || set.items).map((x:any)=>x.questionId);
    counts[set.id] = {ai: ids.filter(id=>aiIds.has(id)).length, ocr: ids.filter(id=>issues.has(id)).length};
  }
  return {totals,counts};
}

const examInclude = {
  items: { orderBy: { position: 'asc' }, include: { question: { include: { revision: true } } } },
} as const;
type Exam = Prisma.GrammarSetGetPayload<{include: typeof examInclude}>;

export async function examKeys(tx: Prisma.TransactionClient, id: string) {
  const exam = await tx.grammarSet.findFirst({
    where: { id },
    include: {
      items: { orderBy: { position: 'asc' }, include: { question: { include: { revision: true } } } },
    },
  });
  check(exam, 'Không tìm thấy bộ luyện hoặc đề thi.');
  return reviewDetails(exam);
}
function reviewDetails(exam: Exam) {
  const meta = JSON.parse(exam.metadataJson || '{}');
  const entries = exam.items.map(({ position, question }) => {
    const { revision, ...row } = question;
    const card = read(question);
    const originalId = meta.answerIndex?.[position - 1]?.questionId ?? row.id;
    const alias = card.aliases?.find((a) => a.id === originalId);
    const original = alias?.answer || card.pendingAnswer || card.answer;
    const ai = enabledAI(card);
    const { analysis, candidate, analysisReview } = original;
    const confirmed = question.approved && canGrade(card);
    const status = ai && confirmed ? 'ai_enabled' : (card.review?.method === 'display_only' || (card.review?.method === 'auto_import' && !confirmed)) ? 'display_only'
      : confirmed ? (row.source ? 'verified' : 'author_keyed')
      : card.answer.status === 'verified' || card.answer.status === 'pending' ? 'pending' : original.status;
    const order = optionOrder(card, originalId);
    const options = order.map((key, i) => ({
      id: key, label: String.fromCharCode(65 + i), text: card.options.find(o => o.id === key)!.text,
    }));
    const key = (ai || card.answer).correctOptionIds[0];
    const option = options.find(o => o.id === key);
    const value = option ? option.label + '. ' + option.text : (ai || card.answer).acceptedAnswers.join(' / ');
    const conflict = !!card.pendingAnswer || !!analysis && (analysis.agreesWithOcrCandidate === false ||
      (card.type === 'single_choice' && !!candidate && candidate.proposedOptionId !== analysis.proposedOptionId));
    const repair = original.proposedFormatRepair;
    const ocrIssue = card.questionDisplay?.mode === 'needs_review' || !!repair || conflict || !!analysis?.questionFormatNeedsReview ||
      card.reviewFlags.some(flag => ['blank_marker_may_be_missing','option_text_needs_review',
        'option_labels_incomplete_or_ambiguous','duplicate_option_text',
        'ai_ocr_answer_disagreement'].includes(flag));
    const single = card.type === 'single_choice' && card.options.length >= 2 &&
      card.options.every(o=>o.text.trim()) &&
      new Set(card.options.map(o=>o.text.trim().toLowerCase())).size === card.options.length &&
      card.options.some(o=>o.id===analysis?.proposedOptionId && o.text===analysis.optionText);
    const fill = card.type === 'fill_in' && !!analysis?.proposedAcceptedAnswers?.length;
    const eligible = !!analysis && !ocrIssue && !row.approved && row.source && !row.duplicate &&
      !row.published && row.missing && !value && original.status === 'ai_analyzed_unverified' &&
      card.status === 'needs_review' && !card.review && (single || fill) && !!card.stem.trim() &&
      (!original.displayAnswer || !!original.aiKey);
    const suggestion = original.displayAnswer?.texts.join(' / ') ||
      analysis?.proposedAcceptedAnswers?.join(' / ') || analysis?.optionText;
    return { position, originalId, status, candidate, analysis, analysisReview, options, conflict,
      eligible, aiReady: eligible && !!original.aiKey, ocrIssue, repair, suggestion, value, ...row, card };
  });
  return { entries, sourceId: meta.sourceFileId, audit: meta.evidenceAudit || [], title: exam.title,
    complete: !meta.itemCount || meta.itemCount === entries.length };
}

type Selection = { id: string; revisionId: string; explanation?: string; key?: string };
export async function approveKeys(id: string, body: {
  selections: Selection[]; confirm: boolean; complete: boolean; mode?: 'verify' | 'ai';
}, reviewerId: string) {
  check(body.confirm === true && body.complete === true, 'Cần xác nhận nội dung, đáp án và quyền sử dụng.');
  check(!body.mode || ['verify','ai'].includes(body.mode), 'Chế độ duyệt không hợp lệ.');
  const selected = body.selections;
  check(Array.isArray(selected) && selected.length && new Set(selected.map(s => s?.id)).size === selected.length,
    'Chọn các câu khác nhau trong cùng một đề.');
  return prisma.$transaction(async tx => {
    const details = await examKeys(tx, id);
    return applySelections(tx, id, details, selected, reviewerId, body.mode === 'ai');
  }, { timeout: 60000 });
}

async function applySelections(tx: Prisma.TransactionClient, id: string, details: ReturnType<typeof reviewDetails>,
  selected: Selection[], reviewerId: string, enableAI: boolean) {
    const { entries, complete } = details;
    check(complete, 'Đề chưa đủ số câu gốc.');
    const byId = new Map(entries.map(e => [e.id, e]));
    const reviewedAt = new Date().toISOString();
    for (const selection of selected) {
      const entry = byId.get(selection?.id);
      check(entry && entry.revisionId === selection.revisionId, 'Câu hỏi đã thay đổi hoặc sai đề. Hãy tải lại.');
      check(entry.eligible && entry.analysis, 'Câu ' + entry.position + ' cần kiểm tra riêng.');
      const { card, analysis, revisionId: previousRevisionId } = entry;
      const explanation = selection.explanation ?? analysis.explanation ?? '';
      check(typeof explanation === 'string' && explanation.length <= 12000, 'Lời giải không hợp lệ.');
      const fill = card.type === 'fill_in';
      const key = selection.key ?? (fill ? analysis.proposedAcceptedAnswers?.join('|') : analysis.proposedOptionId);
      check(typeof key === 'string' && key.trim() && key.length <= 4000, 'Thiếu đáp án.');
      check(!enableAI || (entry.aiReady && selection.key === undefined), 'Chỉ bật chấm AI cho khóa gốc đã kiểm tra.');
      const reviewed: Card = {
        ...card, status: 'reviewed', rightsStatus: 'confirmed', reviewFlags: [],
        answer: enableAI ? { ...card.answer, status: 'ai_enabled' } : {
          ...card.answer, status: 'verified', correctOptionIds: fill ? [] : [key],
          acceptedAnswers: fill ? key.split('|').map(s=>s.trim()).filter(Boolean) : [],
        },
        explanation: explanation.trim() || null,
        review: { reviewerId, reviewedAt, previousRevisionId, examId: id, method: enableAI ? 'ai_enabled' : 'ai_review' },
      };
      check(canGrade(reviewed), 'Câu ' + entry.position + ' chưa đủ điều kiện chấm.');
      const revisionId = digest(reviewed);
      await tx.grammarRevision.create({ data: { id: revisionId, bodyJson: JSON.stringify(reviewed) } });
      const update = await tx.grammarQuestion.updateMany({
        where: { id: entry.id, revisionId: previousRevisionId, approved: false, published: false },
        data: { revisionId, approved: true, published: true, missing: false },
      });
      check(update.count === 1, 'Câu hỏi vừa thay đổi. Hãy tải lại.');
    }
    return { approved: selected.length };
}

const sourceInclude = {
  ...examInclude,
  topic: {select: {published: true}},
  lesson: {select: {published: true, deleted: true, topicId: true}},
} as const;
const sourceWhere = { source: true, exam: true, published: false };

function inspectSource(exam: Prisma.GrammarSetGetPayload<{include: typeof sourceInclude}>) {
  const meta = JSON.parse(exam.metadataJson || '{}');
  const details = reviewDetails(exam);
  const { entries } = details;
  const invalid = entries.filter(e => !e.aiReady && !(e.approved && e.published &&
    approvedContent(e.card) && (canGrade(e.card) || e.status === 'display_only')));
  const ai = entries.filter(e => e.aiReady).map(({id, revisionId}) => ({id, revisionId}));
  let reason = '';
  if (!exam.topic.published || (exam.lessonId && (!exam.lesson?.published ||
      exam.lesson.deleted || exam.lesson.topicId !== exam.topicId))) reason = 'Chuyên đề hoặc bài chưa đăng';
  else if (meta.catalogue?.section !== 'source_exams' || !details.complete ||
      !entries.length || entries.length !== meta.catalogue.questionCount ||
      !exam.items.every((item, i) => item.position === i + 1 &&
        meta.answerIndex?.[i]?.questionId === item.questionId && inScope(exam, item.question, meta.scope))) {
    reason = 'Kiểm tra số câu, thứ tự và phạm vi của đề';
  } else if (invalid.length) {
    reason = 'Cần duyệt riêng câu ' + invalid.map(e => e.position).join(', ');
  }
  const version = digest([exam.id, exam.title, exam.topicId, exam.lessonId, exam.seconds, exam.metadataJson,
    entries.map(e => [e.id, e.revisionId, e.approved, e.published])]);
  return {
    details, ai,
    summary: { id: exam.id, topicId: exam.topicId, title: exam.title, count: entries.length,
      aiCount: ai.length, version, reason },
  };
}

export async function sourceQueue() {
  const exams = await prisma.grammarSet.findMany({
    where: sourceWhere, include: sourceInclude, orderBy: [{ topicId: 'asc' }, { id: 'asc' }],
  });
  return exams.map(exam => inspectSource(exam).summary);
}

export async function activateExams(body: {
  selections: { id: string; version: string }[]; seconds: number; confirm: boolean; approveAI?: boolean;
}, reviewerId: string) {
  const { selections, seconds } = body;
  check(body.confirm === true, 'Cần xác nhận đã kiểm tra đủ đề và quyền sử dụng.');
  check(Number.isInteger(seconds) && seconds > 0 && seconds <= 86400, 'Thời lượng đề không hợp lệ.');
  check(Array.isArray(selections) && selections.length && selections.every(s =>
    typeof s?.id === 'string' && typeof s.version === 'string') &&
    new Set(selections.map(s => s.id)).size === selections.length, 'Danh sách đề không hợp lệ.');
  return prisma.$transaction(async tx => {
    const selected = new Map(selections.map(s => [s.id, s.version]));
    const exams = await tx.grammarSet.findMany({
      where: { ...sourceWhere, id: { in: [...selected.keys()] } }, include: sourceInclude, orderBy: { id: 'asc' },
    });
    check(exams.length === selected.size, 'Có đề đã thay đổi hoặc không thuộc danh sách chờ duyệt.');
    let approvedKeys = 0;
    for (const exam of exams) {
      const { summary, details, ai } = inspectSource(exam);
      check(selected.get(exam.id) === summary.version, 'Đề vừa thay đổi. Hãy tải lại danh sách.');
      check(!summary.reason, exam.title + ' · ' + summary.reason);
      if (ai.length) {
        check(body.approveAI === true, 'Cần xác nhận riêng các khóa AI trước khi bật chấm.');
        await applySelections(tx, exam.id, details, ai, reviewerId, true);
        approvedKeys += ai.length;
      }
      const meta = JSON.parse(exam.metadataJson!);
      meta.publicationReview = { reviewerId, reviewedAt: new Date().toISOString(),
        approvedKeys: ai.length, confirmedRights: true, version: summary.version };
      const updated = await tx.grammarSet.updateMany({
        where: { ...sourceWhere, id: exam.id },
        data: { seconds, published: true, metadataJson: JSON.stringify(meta) },
      });
      check(updated.count === 1, 'Đề đã thay đổi. Vui lòng tải lại.');
    }
    return { activated: exams.length, approvedKeys };
  }, { isolationLevel: 'Serializable', timeout: 120000 });
}
