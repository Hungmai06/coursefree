export async function api(path: string, body?: unknown) {
  const res = await fetch('/api/grammar/' + path, {
    cache: 'no-store',
    ...(body === undefined
      ? {}
      : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error || 'Không thể tải dữ liệu. Hãy thử lại.');
  return data;
}
export const root = '/hoc-tieng-anh',
  base = root + '/ngu-phap';
export const panel = 'rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-xs space-y-4';
export const field = 'rounded-lg border border-slate-300 bg-white text-sm px-3 py-2 min-w-0 max-w-full';
export const link =
  'inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 px-4 py-2 font-semibold text-sm text-white';
export type Lesson = {
  id: string;
  title: string;
  minutes: number;
  progress: null | { theory: boolean; practice: boolean; updatedAt: string };
};
export type SetInfo = {
  category?: string;
  topicId: string;
  scope: 'lesson' | 'topic' | 'course_review';
  attempts: number;
  best: number | null;
  activeId?: string;
  id: string;
  title: string;
  exam: boolean;
  seconds: number | null;
  section: 'source_exams' | 'additional_exams' | 'quick_checks';
  canStart: boolean;
  lessonId: string | null;
  _count: { items: number };
};
export type Topic = {
  id: string;
  title: string;
  position: number;
  questions: number;
  sets: SetInfo[];
  lessons: Lesson[];
};
export type Feedback = {
  correct: boolean | null;
  source?: 'ai' | 'official' | 'missing';
  studentAnswer: string;
  fillPatterns?: string[][][];
  analysisSteps?: {label:string; value:string}[];
  translation?: string;
  key: string;
  explanation: string;
  answerFeedback?: string;
  formula?: string;
  knowledge?: string;
  sentence?: string;
  mistakes?: string[];
  related?: string;
};
export type Question = {
  id: string;
  stem: string;
  targetWord?: string;
  instruction?: string;
  needsReview?: boolean;
  type: string;
  options: { id: string; text: string; sourceLabel?: string }[];
  result?: Feedback;
  version: string;
};
export function done(l: Lesson) {
  return Boolean(l.progress?.theory && l.progress.practice);
}
