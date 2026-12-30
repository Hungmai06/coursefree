import { createHash } from 'node:crypto';
import { Prisma, GrammarRevision } from '@prisma/client';
import type { QuestionDisplay } from './display';
import { choiceText, solutionFor, type SolutionFeedback, type LessonNote } from './solution';
import { matchesFill, type FillPattern } from './fill';
import { matchesAnswer, normalizeFillBlank } from '../lib/englishGrading';

export class Invalid extends Error {}
export function check(value: unknown, message: string): asserts value {
  if (!value) throw new Invalid(message);
}
export function digest(value: unknown) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
export type Card = {
  questionDisplay?: QuestionDisplay;
  fillPatterns?: FillPattern[];
  translation?: string | null;
  manualFeedback?: {
    analysisSteps: {label:string; value:string}[];
    sentence?: string;
    reasons: string[];
  };
  solutionFeedback?: SolutionFeedback;
  lessonNotes?: LessonNote[];
  pendingAnswer?: Card['answer'];
  stem: string;
  type: string;
  options: { id: string; text: string; sourceLabel?: string }[];
  answer: {
    answerSlots?: { position: number; acceptedAnswers: string[] }[];
    status: string;
    correctOptionIds: string[];
    acceptedAnswers: string[];
    explanation?: string;
    displayAnswer?: { explanation?: string; label?: string | null; labels?: string[]; texts: string[] };
    aiKey?: { correctOptionIds: string[]; acceptedAnswers: string[] };
    proposedFormatRepair?: { after: {stem: string; type: string; options: Card['options']} };
    analysis?: {
      proposedAcceptedAnswers?: string[];
      proposedOptionId: string | null;
      proposedLabel: string | null;
      optionText: string;
      method: string;
      explanation: string | null;
      agreesWithOcrCandidate: boolean | null;
      questionFormatNeedsReview: boolean;
    };
    analysisReview?: { reason: string };
    candidate?: {
      proposedOptionId: string;
      sourceId: string;
      page: number;
      sourceLabel: string;
      optionText: string;
      ocrText: string;
    };
    evidenceSourceIds?: string[];
  };
  explanation: string | null;
  review?: {
    keyConflict?: boolean;
    reviewerId: string;
    reviewedAt: string;
    previousRevisionId: string | null;
    examId?: string;
    method: 'auto_import' | 'manual' | 'ai_review' | 'ai_enabled' | 'display_only';
  };
  theoryAnchor?: string;
  reviewFlags: string[];
  rightsStatus: string;
  status: string;
  sourceOccurrences: { sourceId: string; extractionMethod: string }[];
  aliases?: { id: string; answer: Card['answer']; optionOrder: string[]; [key: string]: unknown }[];
};

export function read(q: { revision: GrammarRevision }): Card {
  return JSON.parse(q.revision.bodyJson);
}
export function enabledAI(c: Card) {
  if (c.review?.keyConflict) return undefined;
  // Misread option boundaries can put a second option inside a V9 free-text key.
  if (c.type === 'fill_in' && c.answer.analysis?.method === 'v9_clean_text_answer_reconciliation' &&
      c.answer.aiKey?.acceptedAnswers.some(text => /___|\s[B-D][.)]?\s/.test(text))) return undefined;
  if (c.questionDisplay && c.solutionFeedback?.gradingMode !== 'ai_opt_in') return undefined;
  const approved = c.review?.method === 'auto_import'
    ? c.answer.status === 'ai_analyzed_unverified' && !!c.answer.analysis &&
      !c.answer.correctOptionIds.length && !c.answer.acceptedAnswers.length
    : c.review?.method === 'ai_enabled' && c.answer.status === 'ai_enabled' && c.rightsStatus === 'confirmed';
  return approved && c.status === 'reviewed' && c.answer.aiKey &&
    !c.answer.analysis?.questionFormatNeedsReview && c.answer.analysis?.agreesWithOcrCandidate !== false
    ? c.answer.aiKey : undefined;
}
export function canGrade(c: Card) {
  if (c.questionDisplay?.mode === 'needs_review' ||
    (c.review?.method === 'auto_import' && c.solutionFeedback?.gradingMode === 'display_only_pending_review')) return false;
  const ai = enabledAI(c);
  const key = ai ?? c.answer;
  const reviewedAI = c.review?.method === 'ai_review' && c.status === 'reviewed' && c.answer.status === 'verified';
  if (c.review?.method === 'manual' && !c.explanation?.trim()) return false;
  if (!c.stem.trim() || (!ai && ((!c.explanation?.trim() && !c.answer.explanation?.trim() && !c.solutionFeedback?.whyCorrect && !reviewedAI) ||
      !['author_keyed', 'source_sample_verified', 'verified'].includes(c.answer.status)))) return false;
  if (c.type === 'single_choice') {
    const ids = c.options.map((o) => o.id);
    return (
      ids.length >= 2 &&
      new Set(ids).size === ids.length &&
      c.options.every((o) => o.text.trim()) &&
      new Set(c.options.map((o) => o.text.trim().toLowerCase())).size === ids.length &&
      key.correctOptionIds.length === 1 &&
      ids.includes(key.correctOptionIds[0])
    );
  }
  return (
    ['fill_in', 'rewrite', 'verb', 'correction'].includes(c.type) &&
    key.acceptedAnswers.some((s) => s.trim())
  );
}
// Duplicate occurrences can share a key while displaying options in a different order.
export function optionOrder(card: Card, originalId?: string): string[] {
  const ids = card.options.map((o) => o.id);
  const order = card.aliases?.find((a) => a.id === originalId)?.optionOrder;
  return order && order.length === ids.length && ids.every((id) => order.includes(id)) ? order : ids;
}
export function prompt(id: string, c: Card) {
  const type = c.type === 'unclassified' && c.options.length >= 2 ? 'single_choice' : c.type;
  const display = c.questionDisplay;
  let stem = display?.stem ?? c.stem;
  // A few source lines contain both the infinitive hint and the solution in parentheses.
  // Keep the clue and blanks intact, even for alternate spellings of the same answer.
  const suffix = type === 'fill_in' && display?.formatKind === 'word_form' &&
    /_+\s*\([^)]+\).+[.!?]\s+\(([^()]+)\)$/.exec(stem);
  if (suffix && c.answer.displayAnswer?.texts.some(text =>
    normalizeFillBlank(text) === normalizeFillBlank(suffix[1]))) {
    stem = stem.slice(0, stem.lastIndexOf('(')).trimEnd();
  }
  return { id, stem, type,
    ...(display ? {
      instruction: display.instruction,
      needsReview: display.mode === 'needs_review' || !canGrade(c),
      targetWord: display.targetWord,
    } : {}),
    options: c.options.map(({ id, text, sourceLabel }) => ({
    id, text: c.questionDisplay ? text : choiceText(text, c.solutionFeedback?.optionFeedback.find(o => o.optionId === id)?.text), sourceLabel,
  })) };
}
function formatted(texts: string[], labels: string[] = []) {
  return (labels.length ? labels.join(' / ') + '. ' : '') + texts.join(' / ');
}
export function approvedContent(c: Card) {
  return c.status !== 'needs_review' && (c.review?.method === 'auto_import' ||
    ['original_content', 'confirmed'].includes(c.rightsStatus));
}
export function grade(c: Card, value: string, originalId?: string) {
  check(
    canGrade(c) && approvedContent(c),
    'Câu hỏi chưa được xác nhận để chấm điểm.',
  );
  const ai = enabledAI(c);
  const key = ai ?? c.answer;
  const option = c.type === 'single_choice' ? key.correctOptionIds[0] : null;
  const display = c.answer.displayAnswer;
  const order = optionOrder(c, originalId);
  const label = option ? String.fromCharCode(65 + order.indexOf(option)) : '';
  const texts = option ? [c.options.find(o => o.id === option)!.text] : key.acceptedAnswers;
  // Manual corrections override any proposal still attached to the revision.
  const useDisplay = display && c.answer.status !== 'verified' && !c.aliases &&
    display.texts.length && texts.every(t => display.texts.includes(t));
  const correct = c.fillPatterns && !option
    ? matchesFill(value, c.fillPatterns, key.acceptedAnswers)
    : matchesAnswer(value, option, key.acceptedAnswers);
  const solution = c.solutionFeedback;
  const cleanOption = !c.questionDisplay && option && useDisplay && solution?.correctOptionIds.length === 1 &&
    solution.correctOptionIds[0] === option && texts[0].startsWith(solution.correctAnswerText)
    ? [choiceText(texts[0], solution.correctAnswerText)] : undefined;
  return {
    source: ai ? 'ai' : 'official',
    fillPatterns: c.fillPatterns,
    correct,
    key: useDisplay ? formatted(cleanOption || display.texts, display.labels ?? (label ? [label] : []))
      : formatted(texts, label ? [label] : []),
    ...solutionFor(c, value, correct, order),
    anchor: c.theoryAnchor,
  };
}
export function examResult(c: Card, value: string, originalId?: string) {
  if (canGrade(c) && approvedContent(c))
    return grade(c, value, originalId);
  const alias = c.aliases?.find(a => a.id === originalId);
  const answer = alias?.answer.analysis ? alias.answer : c.answer;
  const texts = answer.displayAnswer?.texts ?? answer.analysis?.proposedAcceptedAnswers ??
    answer.aiKey?.acceptedAnswers;
  const display = answer.displayAnswer;
  const shown = !c.questionDisplay && texts?.length === 1 ? [choiceText(texts[0], c.solutionFeedback?.correctAnswerText)] : texts;
  const key = (shown?.length && formatted(shown, display?.labels)) || answer.analysis?.optionText ||
    c.options.find(o => answer.aiKey?.correctOptionIds.includes(o.id))?.text;
  return {
    correct: null, source: key ? (answer.status === 'source_sample_verified' ? 'official' : 'ai') : 'missing', key: key || 'Chưa có đáp án',
    ...solutionFor(c, value, null, optionOrder(c, originalId)),
  };
}
export function validateTheory(t: any) {
  check(
    typeof t?.summary === 'string' && Array.isArray(t.sections) && t.sections.length,
    'Lý thuyết cần tóm tắt và các mục.',
  );
  for (const section of t.sections) {
    check(
      typeof section?.title === 'string' &&
        (section.items === undefined || Array.isArray(section.items)) &&
        (section.detail === undefined || typeof section.detail === 'string') &&
        (section.value === undefined || typeof section.value === 'string') &&
        (typeof section.value === 'string' || Array.isArray(section.items)),
      'Mục lý thuyết thiếu tiêu đề hoặc nội dung.',
    );
    for (const line of section.items ?? [])
      check(
        typeof line === 'string' ||
          (line && typeof line === 'object' && Object.values(line).every((v) => typeof v === 'string')),
        'Nội dung lý thuyết không hợp lệ.',
      );
  }
}
export const visibleLesson = { published: true, deleted: false, topic: { published: true } };
const parent = { topic: { published: true }, OR: [{ lessonId: null }, { lesson: visibleLesson }] };
export const visibleQuestion: Prisma.GrammarQuestionWhereInput = {
  ...parent,
  published: true,
  approved: true,
  missing: false,
};
export const examQuestion: Prisma.GrammarQuestionWhereInput = { ...parent, published: true, approved: true };
export const visibleSet: Prisma.GrammarSetWhereInput = {
  ...parent,
  published: true,
  AND: [{ OR: [
    {exam: true, seconds: {gt:0}, items:{ some: {}, every: { question: examQuestion }}},
    {exam: false, items:{ some: {}, every: { question: examQuestion }}},
  ]}],
};
export function shuffle<T>(list: T[]) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
