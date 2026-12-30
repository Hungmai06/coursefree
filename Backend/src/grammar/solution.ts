import { normalizeFillBlank } from '../lib/englishGrading';
import type { Card } from './content';

export type SolutionFeedback = {
  gradingMode?: string;
  analysisSteps?: { label: string; value: string }[];
  requiresReview?: boolean;
  correctAnswerText: string;
  correctOptionIds: string[];
  ruleTitle: string;
  whyCorrect: string;
  completedSentence: string | null;
  explanation: string;
  whyIncorrectDefault: string;
  visibility: string;
  optionFeedback: { optionId: string; label: string; text: string; reason: string }[];
  inputFeedback: {
    knownMistakes: { matches: string[]; reason: string }[];
    blank: string;
    fallback: string;
  };
};

export type LessonNote = { title: string; formula: string; mistake?: string };

// Pin the theory alongside the question so exam history never picks up a later lesson edit.
export function lessonNote(lesson: Record<string, any>): LessonNote {
  const sections: { id: string; value?: string; items?: {incorrect:string;correct:string}[] }[] = lesson.theory.sections;
  const example = sections.find(s => s.id === 'mistake')?.items?.[0];
  return {
    title: lesson.title,
    formula: sections.find(s => s.id === 'formula')?.value || '',
    mistake: example?.incorrect && example?.correct ? example.incorrect + ' → ' + example.correct : undefined,
  };
}

export function hasSolution(card: Card) {
  const f = card.solutionFeedback;
  const text = (v: unknown) => typeof v === 'string' && !!v.trim();
  if (!f || f.visibility !== 'after_answer_or_submit_only' ||
      !text(f.correctAnswerText) || !text(f.whyCorrect) || !text(f.ruleTitle) ||
      !text(f.whyIncorrectDefault) || !text(f.explanation) ||
      (f.completedSentence != null && !text(f.completedSentence)) ||
      !Array.isArray(f.optionFeedback) || !Array.isArray(f.correctOptionIds) ||
      !Array.isArray(f.inputFeedback?.knownMistakes) || !text(f.inputFeedback.blank)) return false;
  const ids = new Set(card.options.map(o => o.id));
  return f.optionFeedback.length === ids.size &&
    f.optionFeedback.every(o => o && ids.delete(o.optionId) && text(o.reason) && text(o.text)) &&
    f.inputFeedback.knownMistakes.every(m => m && Array.isArray(m.matches) && m.matches.length &&
      m.matches.every(text) && text(m.reason));
}

// A source exam may test several rules. Use the rule to select a theory example
// without changing the lesson/topic used for the catalogue or progress.
const rules: [RegExp, string][] = [
  [/^Hiện tại đơn/, 't01-present-simple'], [/^Hiện tại tiếp/, 't01-present-continuous'],
  [/^Hiện tại hoàn/, 't01-present-perfect'], [/^Quá khứ hoàn/, 't01-past-perfect'],
  [/^(Quá khứ|Phối thì với while)/, 't01-past-simple-continuous'], [/^Tương lai/, 't01-future'],
  [/^(Phối|Mệnh đề thời gian)/, 't01-sequence'], [/^Phân loại động từ/, 't02-verb-types'],
  [/^(Trợ động từ|Have)/, 't02-auxiliaries'], [/^Động từ nguyên mẫu/, 't03-infinitive'],
  [/^Danh động từ/, 't03-gerund'], [/have \+ V3$/, 't04-modal-perfect'],
  [/^(Động từ khuyết|Must|Can|May|Will|Không bắt buộc|Lời khuyên)/, 't04-modal-basic'],
  [/^(Bị động với|Cấu trúc nhờ)/, 't05-passive-special'], [/^(Bị động|Câu chủ động)/, 't05-passive-basic'],
  [/^Lời nói gián tiếp/, 't06-reported-statements'], [/^Câu hỏi gián tiếp/, 't06-reported-questions'],
  [/^(Mệnh lệnh|Tường thuật|Động từ tường thuật)/, 't06-reported-orders'],
  [/^Điều kiện loại 0/, 't07-conditional-real'], [/^Điều kiện/, 't07-conditional-unreal'],
  [/^Câu hỏi đuôi (với I am|với Let|mệnh lệnh)/, 't08-tag-special'], [/^Câu hỏi đuôi/, 't08-tag-basic'],
  [/^Mạo từ không/, 't09-articles-indefinite'], [/^(Mạo từ xác|Không dùng mạo từ|The \+)/, 't09-articles-definite'],
  [/^Danh từ/, 't10-nouns'], [/^Trạng từ/, 't10-adverbs'], [/^Tính từ/, 't10-adjectives'],
  [/^(Từ loại|Cấu tạo từ)/, 't10-word-formation'], [/^So sánh (kép|bội)/, 't11-comparison-advanced'],
  [/^(So sánh|Cấp so sánh)/, 't11-comparison'], [/^Phân từ/, 't13-participles'],
  [/^(Chủ ngữ|Đơn vị đo|Hòa hợp với)/, 't14-agreement-special'], [/^Hòa hợp chủ/, 't14-agreement'],
  [/^Mệnh đề quan hệ/, 't15-relative-pronouns'], [/^Câu chẻ/, 't15-cleft'],
  [/^Mệnh đề danh từ/, 't16-noun-clause'], [/^Mệnh đề trạng ngữ/, 't16-adverb-clause'],
  [/^Rút gọn/, 't16-reduction'], [/^(Đảo ngữ câu điều kiện|No sooner|Hardly)/, 't17-other-inversion'],
  [/^Đảo ngữ/, 't17-negative-inversion'], [/Giả định cách|Mệnh đề giả định/, 't18-subjunctive'],
  [/^Wish/, 't18-wish'], [/^Liên kết ý/, 't19-connectors'],
  [/^(Either|Both|Whether|Not only|Liên từ)/, 't19-conjunctions'],
  [/^Giới từ đi với/, 't20-preposition-collocation'], [/^Cụm động từ/, 't21-phrasal-meaning'],
];

export function notesFor(rule: string, ownLesson: string | null, topicLessons: string[], notes: Map<string, LessonNote>) {
  const match = rules.find(([pattern]) => pattern.test(rule));
  const id = match ? 'grammar-' + match[1] : ownLesson;
  const ids = id && notes.has(id) ? [id] : topicLessons;
  return ids.map(key => notes.get(key)!);
}

// Prefer the original wording unless extraction appended the next passage or a footer.
export function choiceText(text: string, cleaned?: string) {
  if (cleaned && text.startsWith(cleaned) && /^ (Vi quyén|Read the following )/.test(text.slice(cleaned.length)))
    return cleaned;
  return text;
}

// Only call after an answer or submission. The grading key is independent of explanatory text.
export function solutionFor(card: Card, value: string, correct: boolean | null, order: string[]) {
  const answer = card.answer;
  const manual = card.review?.method === 'manual' || card.review?.method === 'ai_review';
  const custom = manual ? card.manualFeedback : undefined;
  const f = manual ? undefined : card.solutionFeedback;
  const choice = card.type === 'single_choice' || (card.type === 'unclassified' && card.options.length >= 2);
  const chosen = choice ? card.options.find(o => o.id === value) : undefined;
  const option = chosen && f?.optionFeedback.find(o => o.optionId === chosen.id);
  const label = chosen?.sourceLabel || option?.label || String.fromCharCode(65 + order.indexOf(value));
  const studentAnswer = chosen ? label + '. ' + (card.questionDisplay ? chosen.text : choiceText(chosen.text, option?.text)) : value.trim();
  const input = f?.inputFeedback;
  const mistakes = input?.knownMistakes ?? [];
  let answerFeedback = chosen ? custom?.reasons[card.options.indexOf(chosen)] || undefined : undefined;
  if (f) {
    if (!value.trim()) answerFeedback = input?.blank;
    else if (option) answerFeedback = option.reason;
    else if (!choice && correct !== true) {
      const normalized = normalizeFillBlank(value);
      const mistake = mistakes.find(m => m.matches.some(v => normalizeFillBlank(v) === normalized));
      answerFeedback = mistake?.reason || (correct === false ? f.whyIncorrectDefault || input?.fallback : undefined);
    }
  }
  const explanation = f?.whyCorrect || card.explanation?.trim() || (!manual &&
    (answer.explanation || answer.displayAnswer?.explanation || f?.explanation || answer.analysis?.explanation)) || '';
  const notes = card.lessonNotes || [];
  const formula = notes.map(n => notes.length > 1 ? n.title + ' — ' + n.formula : n.formula)
    .filter(Boolean).join('\n');
  const otherMistakes = mistakes.map(m => m.reason).filter(reason => reason !== answerFeedback);
  const common = otherMistakes.length ? otherMistakes : notes.flatMap(n => n.mistake ? [n.mistake] : []);
  return {
    studentAnswer, explanation, answerFeedback,
    analysisSteps: custom?.analysisSteps || f?.analysisSteps,
    translation: (!manual || custom) && card.translation || undefined,
    knowledge: f?.ruleTitle, formula: formula || undefined,
    sentence: custom?.sentence || f?.completedSentence || undefined,
    mistakes: [...new Set(common)],
  };
}
