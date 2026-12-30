import { check, digest } from './content';

type Row = Record<string, any>;
type CatalogueItem = { section: string; position: number; questionCount: number };
const groups = [
  ['sourceExams', 'sourceExamIds', 'source_exams'],
  ['additionalExams', 'additionalExamIds', 'additional_exams'],
  ['quickChecks', 'quickCheckExamIds', 'quick_checks'],
] as const;

// Materialize the topic order on each set. A lesson must be an exact subset of its topic.
export function catalogueIndex(data: Row) {
  const catalogue = data.examCatalogue;
  check(catalogue?.version === 1 && Array.isArray(catalogue.topics) &&
    catalogue.topics.length === data.topics.length, 'Thiếu danh mục đề thi.');
  const exams = new Map<string, Row>(data.exams.map((s: Row) => [s.id, s]));
  const result = new Map<string, CatalogueItem>();
  let sources = 0, occurrences = 0;
  for (const topic of data.topics) {
    const listing = catalogue.topics.find((t: Row) => t.topicId === topic.id);
    check(listing && groups.every(([field]) => Array.isArray(listing[field])), 'Thiếu danh mục ' + topic.id);
    let position = 0;
    for (const [field, , section] of groups) {
      for (const entry of listing[field]) {
        const exam = exams.get(entry?.examId);
        check(exam && !result.has(exam.id) && exam.topicId === topic.id &&
          ['topicId', 'lessonId', 'scope', 'origin', 'examCategory', 'status', 'title'].every(k => exam[k] === entry[k]) &&
          entry.questionCount === exam.items.length && entry.answerDisplayCount === exam.items.length &&
          entry.catalogueVisibility === 'visible_metadata' && entry.attemptGate === 'approved_content_only' &&
          exam.displayConfig.catalogueSection === section &&
          (exam.origin === 'source_extract' ? 'source_exams' :
            exam.examCategory === 'quick_check' ? 'quick_checks' : 'additional_exams') === section,
          'Sai liên kết hoặc số câu trong danh mục: ' + entry?.examId);
        result.set(exam.id, { section, position: ++position, questionCount: entry.questionCount });
      }
    }
    const rows = [topic, ...data.lessons.filter((l: Row) => l.topicId === topic.id)];
    for (const row of rows) {
      const view = row.examView;
      const ordered: string[] = [];
      for (const [field, ids] of groups) {
        const entries = listing[field].filter((s: Row) => row === topic || s.lessonId === row.id);
        const expected = entries.map((s: Row) => s.examId);
        check(digest(view?.[ids] ?? null) === digest(expected), 'Sai ' + ids + ' tại ' + row.id);
        ordered.push(...expected);
      }
      check(digest(view.examIds ?? null) === digest(ordered) && digest(row.examIds) === digest(ordered),
        'Sai thứ tự đề thi tại ' + row.id);
    }
    const count = listing.sourceExams.reduce((n: number, s: Row) => n + s.questionCount, 0);
    check(listing.sourceExamCount === listing.sourceExams.length && listing.sourceExamQuestionOccurrences === count,
      'Sai số lượng đề nguồn tại ' + topic.id);
    sources += listing.sourceExams.length;
    occurrences += count;
  }
  check(result.size === exams.size && sources === 133 && catalogue.sourceExamCount === sources &&
    occurrences === (['8.0.0','9.0.0'].includes(data.packageVersion) ? 3449 : 3439) && catalogue.sourceExamQuestionOccurrences === occurrences,
    'Danh mục phải đủ 133 đề nguồn và đúng số lượt câu.');
  return result;
}
