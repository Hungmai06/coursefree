import { check } from './content';

export type QuestionDisplay = {
  mode: 'text' | 'source_image' | 'needs_review';
  stem: string;
  targetWord?: string;
  formatKind?: string;
  instruction: string;
  requiresReview: boolean;
  attemptGate: string;
  sourceImage?: { sourceId: string; page: number; mimeType: 'image/jpeg'; base64: string; alt: string };
};
type Row = Record<string, any>;
const text = (v: unknown) => typeof v === 'string' && !!v.trim();

export function validateDisplay(q: Row, textOnly = false) {
  const d: QuestionDisplay = q.questionDisplay;
  const f = q.solutionFeedback;
  check(d && ['text','source_image','needs_review'].includes(d.mode) &&
    text(d.stem) && text(d.instruction) && typeof d.requiresReview === 'boolean' &&
    (d.mode === 'text' || d.requiresReview) && (d.mode !== 'source_image' || d.sourceImage) &&
    (q.translation == null || text(q.translation)), 'Thiếu nội dung hiển thị: ' + q.id);
  check(Array.isArray(f?.analysisSteps) && f.analysisSteps.length &&
    f.analysisSteps.every((s: Row) => s && text(s.label) && text(s.value)) &&
    f.gradingMode === (d.mode === 'needs_review' ? 'display_only_pending_review' :
      !q.answer.analysis ? 'official' : q.answer.aiKey ? 'ai_opt_in' : 'display_only_pending_review'),
    'Thiếu phân tích hoặc sai chế độ chấm: ' + q.id);
  if (textOnly) {
    check(d.mode === 'text' && !d.sourceImage && d.stem === q.stem &&
      (!d.targetWord || (text(d.targetWord) && d.stem.includes(d.targetWord))) &&
      (d.formatKind !== 'classify_word' || text(d.targetWord)) &&
      (d.formatKind !== 'fill_blank' || d.stem.includes('_____')) &&
      (q.type !== 'fill_in' || d.formatKind === 'rewrite_sentence' || d.stem.includes('_')),
      'Câu văn bản, từ cần xác định hoặc vị trí trống không hợp lệ: ' + q.id);
    check(q.options.every((o: Row,i: number) => text(o.text) &&
      (!o.sourceLabel || o.sourceLabel === String.fromCharCode(65 + i)) &&
      f.optionFeedback.some((item:Row) => item.optionId === o.id && item.text === o.text)),
      'Sai phương án hoặc liên kết lời giải: ' + q.id);
  }
  const img = d.sourceImage;
  if (img) {
    check(img.mimeType === 'image/jpeg' && typeof img.base64 === 'string' &&
      img.base64.length < 2000000 && img.base64.startsWith('/9j/') &&
      q.sourceOccurrences.some((o: Row) => o.sourceId === img.sourceId &&
        img.page >= o.pageStart && img.page <= o.pageEnd), 'Sai ảnh tài liệu: ' + q.id);
    const bytes = Buffer.from(img.base64, 'base64');
    check(bytes.toString('base64') === img.base64 && bytes.at(-2) === 255 && bytes.at(-1) === 217,
      'Ảnh bị thiếu dữ liệu: ' + q.id);
  }
}

export function validateCoverage(data: Row, items: Row[]) {
  check(items.length === 5073 && new Set(items.map(i => i.questionId)).size === data.questions.length,
    'Thiếu câu trong bộ luyện hoặc đề thi.');
  const v9 = data.packageVersion === '9.0.0';
  const report = v9 ? data.v9ReviewAudit : data.v8ReviewAudit;
  if (v9) {
    check(report?.textOnly && data.questionDisplayPolicy?.noSourceImages &&
      data.questions.reduce((n: number, q: Row) => n + (q.questionDisplay.stem.match(/_+/g)?.length || 0),0) === 4392,
      'V9 cần đủ 4.392 chỗ trống và chỉ dùng văn bản.');
  }
  for (const topic of data.topics) {
    const audit = report?.topicBreakdown?.find((t: Row) => t.topicId === topic.id);
    const rows = data.questions.filter((q: Row) => q.topicId === topic.id);
    check(audit?.questions === rows.length && ['text','source_image','needs_review'].every(mode =>
      (audit.format[mode] || 0) === rows.filter((q: Row) => q.questionDisplay.mode === mode).length),
      'Sai số câu hoặc định dạng trong ' + topic.id);
  }
}
