import { Prisma } from '@prisma/client';
import { Card, check, digest, read } from './content';

type Row = Record<string, any>;
export type Patch = { id: string; original: Row; answer: Card['answer']; canonicalId: string };
const same = (x: unknown, y: unknown) => digest(x ?? null) === digest(y ?? null);
function shape(q: Row) {
  return [q.stem, q.type, q.options.map((o: Row) => [o.id, o.text])];
}

// Keep the original prompt until a reviewer explicitly accepts an OCR correction.
export function preparePatches(data: Row, raw: Map<string, Row>) {
  const entries = data.answerPatch?.entries;
  check(Array.isArray(entries) && entries.length, 'Gói V4 thiếu answerPatch.entries.');
  const previews = new Map<string, Row>();
  for (const exam of data.answerKeysByExam)
    for (const row of exam.entries) if (row.aiAnalysis) previews.set(row.questionId, row);
  const patches = new Map<string, Patch>();
  for (const entry of entries) {
    const id = entry.questionId;
    const q = raw.get(id);
    check(q && !patches.has(id) && q.origin === 'source_extract' &&
      entry.overwriteVerifiedOrReviewed === false, 'ID cập nhật không hợp lệ hoặc trùng: ' + id);
    const answer = entry.answer;
    const a = answer?.analysis, key = answer?.aiKey;
    const texts = a?.proposedAcceptedAnswers ?? [a?.optionText];
    const option = q.options.find((o: Row) => o.id === a?.proposedOptionId);
    check(a && answer.status === 'ai_analyzed_unverified' && a.requiresAdminApproval === true &&
      a.useForGrading === false && !answer.correctOptionIds.length && !answer.acceptedAnswers.length &&
      Array.isArray(texts) && texts.length && texts.every(t => typeof t === 'string' && t.trim()) &&
      (a.proposedOptionId ? option?.text === a.optionText && option?.sourceLabel === a.proposedLabel
        : !!a.proposedAcceptedAnswers?.length), 'Đề xuất không hợp lệ: ' + id);
    if (key) check(key.notOfficial === true && key.requiresExplicitAdminEnable === true &&
      !a.questionFormatNeedsReview && a.agreesWithOcrCandidate !== false &&
      same(key.correctOptionIds, a.proposedOptionId ? [a.proposedOptionId] : []) &&
      same(key.acceptedAnswers, a.proposedAcceptedAnswers ?? []), 'Khóa AI không khớp: ' + id);
    const preview = previews.get(id);
    if (preview) check(same(preview.displayAnswer?.texts, texts) && same(preview.aiKey, key),
      'Đáp án hiển thị không khớp: ' + id);
    const repair = entry.proposedFormatRepair;
    if (repair) check(repair.requiresReview && same(shape(q),shape(repair.after)) &&
      same(shape(q.sourceTextBeforeRepair ?? repair.before),shape(repair.before)), 'Sai dữ liệu sửa OCR: ' + id);
    const original = repair?.before ?? q;
    const staged = { ...answer, displayAnswer: preview?.displayAnswer ?? { texts, label: a.proposedLabel },
      ...(repair ? { proposedFormatRepair: repair } : {}) };
    patches.set(id, { id, original, canonicalId: id, answer: staged });
    raw.set(id, { ...q, ...(repair?.before ?? {}), answer: staged });
  }
  return patches;
}

// Calculate against live revisions again at commit time. One canonical row can have several source IDs.
export async function patchPlan(tx: Prisma.TransactionClient, patches: Patch[]) {
  const stats = { answersUpdated: 0, updatedEntries: 0, protectedAnswers: 0, unchangedAnswers: 0,
    unmatchedAnswers: 0, contentConflicts: 0, conflictIds: [] as string[], repairs: 0 };
  const changes: { id: string; previous: string; revisionId: string; bodyJson: string }[] = [];
  if (!patches.length) return { stats, changes };
  const grouped = new Map<string,Patch[]>();
  for (const p of patches) {
    const group = grouped.get(p.canonicalId) ?? [];
    group.push(p);
    grouped.set(p.canonicalId,group);
  }
  const ids = [...grouped.keys()];
  for (let i=0; i<ids.length; i+=300) {
    const rows = await tx.grammarQuestion.findMany({
      where: { id: { in: ids.slice(i,i+300) } }, include: {revision:true},
    });
    for (const row of rows) {
      const card = read(row);
      const group = grouped.get(row.id)!;
      grouped.delete(row.id);
      let dirty = false;
      let queued = false;
      for (const p of group) {
        const alias = row.id === p.id ? undefined : card.aliases?.find(a=>a.id===p.id);
        if (p.id !== row.id && !alias) { stats.unmatchedAnswers++; continue; }
        const target = alias ?? card;
        if (row.approved || row.published || !row.source || card.review || card.status === 'reviewed' ||
            [card.answer,target.answer].some(a=>a.correctOptionIds.length || a.acceptedAnswers.length ||
              ['verified','pending','author_keyed','source_sample_verified'].includes(a.status))) {
          stats.protectedAnswers++; continue;
        }
        const matches = alias
          ? card.stem.trim().toLowerCase() === p.original.stem.trim().toLowerCase() &&
            card.type === p.original.type && alias.optionOrder.length === p.original.options.length &&
            alias.optionOrder.every((key,k)=>card.options.find(o=>o.id===key)?.text.trim().toLowerCase()
              === p.original.options[k].text.trim().toLowerCase())
          : same(shape(card), shape(p.original));
        if (!matches) {
          stats.contentConflicts++;
          stats.conflictIds.push(p.id);
          if (!alias && p.answer.proposedFormatRepair && !same(card.pendingAnswer, p.answer)) {
            card.pendingAnswer = p.answer;
            queued = true;
          }
          continue;
        }
        if (p.answer.proposedFormatRepair) stats.repairs++;
        if (same(target.answer,p.answer)) { stats.unchangedAnswers++; continue; }
        target.answer = p.answer;
        stats.updatedEntries++;
        dirty=true;
      }
      if (dirty) stats.answersUpdated++;
      if (dirty || queued) changes.push({ id: row.id, previous: row.revisionId, revisionId: digest(card), bodyJson: JSON.stringify(card) });
    }
  }
  for(const group of grouped.values()) stats.unmatchedAnswers += group.length;
  // A queued format conflict is not an applied answer.
  return {stats, changes};
}
export async function applyPatches(tx: Prisma.TransactionClient, patches: Patch[], progress: (n:number)=>void) {
  const {stats,changes} = await patchPlan(tx,patches);
  for(let i=0;i<changes.length;i+=100) {
    const batch = changes.slice(i,i+100);
    const existing = new Set((await tx.grammarRevision.findMany({
      where:{id:{in:batch.map(c=>c.revisionId)}},select:{id:true},
    })).map(r=>r.id));
    const data = batch.filter(c=>!existing.has(c.revisionId)).map(c=>({id:c.revisionId,bodyJson:c.bodyJson}));
    if(data.length) await tx.grammarRevision.createMany({data});
    for(const change of batch) {
      const result = await tx.grammarQuestion.updateMany({
        where:{id:change.id,revisionId:change.previous,approved:false,published:false},
        data:{revisionId:change.revisionId},
      });
      check(result.count===1,'Câu đã thay đổi trong lúc nhập. Hãy xem trước lại.');
    }
    progress(i+batch.length);
  }
  return stats;
}
