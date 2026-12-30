import { check, digest } from './content';

type Row = Record<string, any>;

export function inScope(set: Row, q: Row, scope?: string) {
  if (scope === 'course_review')
    return set.id === 'exam-mixed-001' && set.topicId === 'grammar-t22' && !set.lessonId;
  return set.topicId === q.topicId && (!set.lessonId || set.lessonId === q.lessonId);
}

function sameIds(ids: unknown, expected: Row[], parent: string) {
  const valid = new Set(expected.map(r => r.id));
  check(Array.isArray(ids) && ids.length === valid.size && new Set(ids).size === valid.size &&
    ids.every(id => valid.has(id)), 'Danh sách liên kết sai tại ' + parent);
}

export function validateV5(data: Row) {
  const { course, replacementImport: policy, topics, lessons, exams, practiceSets, questions } = data;
  check(course.id === 'english-grammar-22' && course.parentModule?.id === 'english-learning' &&
    policy?.targetCourseId === course.id && policy.targetParentModuleId === course.parentModule.id &&
    policy.mode === 'replace_module_content', 'Sai phạm vi thay thế ngữ pháp.');
  check(topics.length === 22 && lessons.length === 56 && exams.length === 212 &&
    practiceSets.length === 92 && questions.length === (['8.0.0','9.0.0'].includes(data.packageVersion) ? 4467 : 4457) && data.sourceFiles.length === 330,
    'Số lượng dữ liệu không đúng gói ngữ pháp.');
  sameIds(course.topicIds, topics, course.id);
  for (const t of topics) {
    check(/^grammar-t(0[1-9]|1[0-9]|2[0-2])$/.test(t.id), 'Sai chuyên đề ' + t.id);
    sameIds(t.lessonIds, lessons.filter((l: Row) => l.topicId === t.id), t.id);
  }
  for (const row of [...topics, ...lessons]) {
    const match = (s: Row) => row.topicId ? s.topicId === row.topicId && s.lessonId === row.id : s.topicId === row.id;
    sameIds(row.examIds, exams.filter(match), row.id);
    sameIds(row.practiceSetIds, practiceSets.filter(match), row.id);
  }
  for (const s of [...exams, ...practiceSets]) {
    const mixed = s.id === 'exam-mixed-001';
    check(s.scope === (mixed ? 'course_review' : s.lessonId ? 'lesson' : 'topic') &&
      (!mixed || (s.examCategory === 'course_exam' && Array.isArray(s.items))) &&
      (!s.items || s.displayConfig?.scope === s.scope), 'Phạm vi bộ đề không hợp lệ: ' + s.id);
  }
}

export function validateAnswer(q: Row, v8 = false, v9 = false) {
  const { displayAnswer: display, aiKey, analysis, status, correctOptionIds, acceptedAnswers } = q.answer;
  check(!q.review && !q.aliases && !q.pendingAnswer && Array.isArray(display?.labels) &&
    display.labels.every((v: unknown) => typeof v === 'string') &&
    Array.isArray(display.texts) && display.texts.length &&
    display.texts.every((v: unknown) => typeof v === 'string' && v.trim()), 'Thiếu đáp án hiển thị: ' + q.id);
  if (!analysis) {
    check(!aiKey && (q.origin === 'authored' ? status === 'author_keyed' : status === 'source_sample_verified') &&
      (q.type === 'single_choice'
        ? correctOptionIds.length === 1 && q.options.some((o: Row) => o.id === correctOptionIds[0] && o.text === display.texts[0])
        : acceptedAnswers.length && digest(acceptedAnswers) === digest(display.texts)), 'Sai đáp án chính thức: ' + q.id);
    return;
  }
  check(q.origin === 'source_extract' && !correctOptionIds.length && !acceptedAnswers.length &&
    analysis.requiresAdminApproval === true && analysis.useForGrading === false, 'Trạng thái AI sai: ' + q.id);
  if (!aiKey) return;
  check(aiKey.requiresExplicitAdminEnable === true && aiKey.notOfficial === true &&
    (!analysis.questionFormatNeedsReview || (v8 && q.questionDisplay.mode === 'needs_review' &&
      q.solutionFeedback.gradingMode === 'display_only_pending_review')) && (analysis.agreesWithOcrCandidate !== false || (v9 && q.answer.candidate &&
      q.answer.candidate.proposedOptionId !== analysis.proposedOptionId)) &&
    (q.type === 'single_choice'
      ? digest(aiKey.correctOptionIds) === digest([analysis.proposedOptionId]) &&
        !aiKey.acceptedAnswers.length && display.labels[0] === analysis.proposedLabel &&
        digest(display.texts) === digest([analysis.optionText]) &&
        q.options.some((o: Row) => o.id === analysis.proposedOptionId && o.text === analysis.optionText)
      : q.type === 'fill_in' && !aiKey.correctOptionIds.length &&
        digest(aiKey.acceptedAnswers) === digest(display.texts) &&
        digest(aiKey.acceptedAnswers) === digest(analysis.proposedAcceptedAnswers)),
    'Khóa AI không khớp: ' + q.id);
}
