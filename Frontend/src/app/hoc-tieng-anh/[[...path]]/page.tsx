'use client';
import { Theory } from './Theory';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronRight,
  CheckCircle2,
  GraduationCap,
  Layers,
  NotebookPen,
  History,
  Shuffle,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/lib/auth';
import { api, root, base, link, panel, Topic, Lesson, done } from '@/lib/grammar';
import { Exam, Practice, Review, HistoryList } from './quiz';

function Meter({ total, count }: { total: number; count: number }) {
  const percent = total ? Math.round((100 * count) / total) : 0;
  return (
    <div className="space-y-2">
      <div className="flex justify-between text-xs font-medium text-slate-500">
        <span>
          Hoàn thành {count}/{total} bài
        </span>
        <span>{percent}%</span>
      </div>
      <div className="bg-slate-100 rounded-full h-2">
        <div className="h-full rounded-full bg-blue-600" style={{ width: percent + '%' }} />
      </div>
    </div>
  );
}
function nextLesson(topics: Topic[]) {
  const pairs = topics.flatMap((t) => t.lessons.map((l) => ({ l, href: base + '/' + t.id + '/' + l.id })));
  const last = pairs
    .filter((p) => p.l.progress && !done(p.l))
    .sort((a, b) => b.l.progress!.updatedAt.localeCompare(a.l.progress!.updatedAt))[0];
  return (last || pairs.find((p) => !done(p.l)) || pairs[0])?.href;
}
function Hub({ topics }: { topics: Topic[] }) {
  const { user } = useAuth();
  const [old, setOld] = useState<any>(null);
  useEffect(() => {
    fetch('/api/english/roadmap', { cache: 'no-store' })
      .then((r) => r.json())
      .then((data) => {
        const last = data.lastLessonId || localStorage.getItem('english_last_lesson');
        setOld({
          ...data.stats,
          last: data.modules.flatMap((m: any) => m.lessons).some((l: any) => l.id === last) ? last : null,
        });
      })
      .catch(() => setOld({ error: true }));
  }, [user?.id]);
  const lessons = topics.flatMap((t) => t.lessons);
  const modules = [
    {
      title: 'Lấy gốc tiếng Anh',
      description: 'Xây dựng nền tảng qua bài học song ngữ, bài tập và bài thi theo lộ trình.',
      icon: GraduationCap,
      info: old?.error
        ? 'Chưa tải được tiến độ'
        : old
          ? old.totalModules + ' chủ đề · ' + old.totalLessons + ' bài học'
          : 'Đang tải tiến độ…',
      href: '/lay-goc-tieng-anh',
      next: old?.last ? '/lay-goc-tieng-anh/' + old.last : null,
      action: old?.last ? 'Học tiếp' : 'Bắt đầu học',
      count: old?.completedLessons || 0,
      total: old?.totalLessons || 0,
    },
    {
      title: '22 chuyên đề ngữ pháp',
      description: 'Học theo chuyên đề, tự chọn câu luyện và ôn lại những câu từng sai.',
      icon: Layers,
      info:
        topics.length +
        ' chuyên đề · ' +
        lessons.length +
        ' bài · ' +
        topics.reduce((n, t) => n + t.questions, 0) +
        ' câu hỏi · ' +
        topics.flatMap((t) => t.sets).filter((s) => s.exam).length +
        ' đề thi',
      href: base,
      next: null,
      action: 'Xem 22 chuyên đề',
      count: lessons.filter(done).length,
      total: lessons.length,
    },
  ];
  return (
    <>
      <h1 className="text-2xl font-bold sm:text-3xl">Học tiếng Anh</h1>
      <div className="grid lg:grid-cols-2 gap-5">
        {modules.map((m, i) => (
          <section key={m.href} className={panel + ' flex flex-col'}>
            <div
              className={
                'p-3 rounded-xl w-fit ' + (i ? 'bg-teal-50 text-teal-700' : 'bg-blue-50 text-blue-700')
              }
            >
              <m.icon size={28} />
            </div>
            <Link href={m.href} className="text-xl font-bold hover:text-blue-600">
              {m.title}
            </Link>
            <p className="text-slate-600 flex-1">{m.description}</p>
            <strong className="text-xs">{m.info}</strong>
            <Meter total={m.total} count={m.count} />
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <Link href={m.next || m.href} className={link}>
                {m.action} <ArrowRight size={16} />
              </Link>
              {m.href !== base && (
                <Link href={m.href} className="font-semibold text-blue-700">
                  Xem lộ trình
                </Link>
              )}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
const examGroups = [
  ['source_exams', 'Đề thi nguồn'],
  ['additional_exams', 'Đề tự biên soạn'],
  ['quick_checks', 'Kiểm tra nhanh'],
] as const;

function ExamCatalogue({ topic, lesson }: { topic: Topic; lesson?: Lesson }) {
  const exams = topic.sets.filter(s => s.exam && s.scope !== 'course_review' && s.topicId === topic.id &&
    (!lesson || (s.lessonId === lesson.id && s.scope === 'lesson')));
  return (
    <section className={panel}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Thi online · {exams.length} đề</h2>
        {lesson && (
          <Link href={base + '/' + topic.id + '/thi-online'} className="font-medium text-blue-700 hover:underline">
            Xem toàn bộ đề thi của chuyên đề này →
          </Link>
        )}
      </div>
      {examGroups.map(([section, title]) => {
        const rows = exams.filter(s => s.section === section);
        if (!rows.length && section !== 'source_exams') return null;
        return (
          <div key={section} data-section={section}>
            <h3 className="rounded-lg bg-slate-100 px-3 py-2 font-semibold">
              {title} <span className="text-slate-600">({rows.length})</span>
            </h3>
            {!rows.length && <p className="py-3 text-slate-600">Chưa có đề nguồn riêng cho {lesson ? 'bài học' : 'chuyên đề'} này.</p>}
            <div className="divide-y divide-slate-100">
              {rows.map(s => {
                const name = topic.lessons.find(l => l.id === s.lessonId)?.title;
                return (
                  <article key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-1 py-4 sm:px-3">
                    <div className="min-w-0 flex-auto space-y-1 sm:flex-1">
                      <h4 className="font-semibold">{s.title}</h4>
                      <p className="text-xs text-slate-600">
                        {s._count.items} câu
                        {s.seconds && <> · {Math.floor(s.seconds / 60)} phút {s.seconds % 60 ? (s.seconds % 60) + ' giây' : ''}</>}
                        {!lesson && ' · ' + (name || 'Tổng hợp chuyên đề')}
                      </p>
                      {s.attempts > 0 && (
                        <Link className="text-xs text-blue-700" href={base + '/lich-su/' + s.id}>
                          Lịch sử ({s.attempts}){s.best !== null && ' · Cao nhất ' + s.best + '/100'}
                        </Link>
                      )}
                    </div>
                    {s.canStart ? (
                      <Link className={link} href={s.activeId ? base + '/ket-qua/' + s.activeId : base + '/thi/' + s.id}>
                        {s.activeId ? 'Tiếp tục thi' : s.attempts ? 'Thi lại' : 'Bắt đầu thi'}
                      </Link>
                    ) : (
                      <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800">
                        Đang chờ duyệt
                      </span>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        );
      })}
    </section>
  );
}
function LessonView({ topic, lesson, refresh }: { topic: Topic; lesson: Lesson; refresh: () => void }) {
  const [tab, setTab] = useState(0),
    [theory, setTheory] = useState<any>(),
    [error, setError] = useState('');
  const { user } = useAuth();
  useEffect(() => {
    api('lesson/' + lesson.id)
      .then(setTheory)
      .catch((e) => setError(e.message));
  }, [lesson.id]);
  const sets = topic.sets.filter(s => s.topicId === topic.id && s.lessonId === lesson.id && s.scope === 'lesson');
  return (
    <>
      <Link className="text-blue-700 font-medium" href={base + '/' + topic.id}>
        ← {topic.title}
      </Link>
      <h1 className="text-2xl font-bold">{lesson.title}</h1>
      <div className="flex gap-1 bg-slate-200/60 rounded-xl p-1">
        {['Lý thuyết', 'Luyện tập', 'Thi online'].map((name, i) => (
          <button
            key={name}
            aria-pressed={tab === i}
            onClick={() => setTab(i)}
            className={
              'flex-1 py-2.5 rounded-lg font-semibold text-xs sm:text-sm ' +
              (tab === i ? 'bg-white shadow-sm text-blue-700' : 'text-slate-600')
            }
          >
            {name}
            {(i === 0 ? lesson.progress?.theory : i === 1 && lesson.progress?.practice) && ' ✓'}
          </button>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      {tab === 0 && theory && (
        <section className={panel}>
          <Theory theory={theory} />
          <Button
            onClick={async () => {
              try {
                if (user) {
                  await api('read', { lessonId: lesson.id });
                  refresh();
                }
                setTab(1);
              } catch (e: any) {
                setError(e.message);
              }
            }}
          >
            Đã đọc · Luyện tập <ArrowRight size={16} />
          </Button>
        </section>
      )}
      {tab === 1 && (
        <>
          <div className="text-right">
            <Link href={base + '/' + topic.id + '/luyen-tap'} className="font-medium text-blue-700 hover:underline">
              Luyện tập cả chuyên đề →
            </Link>
          </div>
          <Practice
            key={lesson.id}
            topics={[topic]}
            lessonId={lesson.id}
            sets={sets.filter((s) => !s.exam)}
            refresh={refresh}
          />
        </>
      )}
      {tab === 2 && <ExamCatalogue topic={topic} lesson={lesson} />}
    </>
  );
}
function Topics({ topics }: { topics: Topic[] }) {
  return (
    <>
      <h1 className="text-2xl font-bold">22 chuyên đề ngữ pháp</h1>
      <div className="flex gap-2 flex-wrap">
        {[
          ['luyen', 'Tự tạo bài luyện', Shuffle],
          ['so-tay', 'Sổ tay câu sai', NotebookPen],
          ['lich-su', 'Lịch sử thi', History],
        ].map(([path, label, Icon]: any) => (
          <Link
            href={base + '/' + path}
            key={path}
            className="inline-flex items-center gap-2 rounded-lg border bg-white px-3 py-2 font-medium text-blue-700"
          >
            <Icon size={16} />
            {label}
          </Link>
        ))}
      </div>
      {topics.flatMap(t => t.sets).filter(s => s.exam && s.scope === 'course_review').map(s => (
        <section key={s.id} className={panel + ' flex flex-wrap items-center justify-between gap-3'}>
          <div>
            <h2 className="font-semibold">Tổng ôn toàn khóa</h2>
            <p className="text-slate-600">{s.title} · {s._count.items} câu từ nhiều chuyên đề</p>
            {s.attempts > 0 && <Link className="text-blue-700" href={base + '/lich-su/' + s.id}>Lịch sử ({s.attempts})</Link>}
          </div>
          {s.canStart ? <Link className={link} href={base + (s.activeId ? '/ket-qua/' + s.activeId : '/thi/' + s.id)}>
            {s.activeId ? 'Tiếp tục thi' : 'Bắt đầu thi'}
          </Link> : <span>Đang chờ duyệt</span>}
        </section>
      ))}
      {!topics.length && <p className={panel}>Nội dung đang chờ quản trị viên xuất bản.</p>}
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {topics.map((t) => (
          <article key={t.id} className={panel + ' flex flex-col'}>
            <Link href={base + '/' + t.id} className="flex-1 space-y-2">
              <span className="text-xs font-semibold text-blue-700">
                CHUYÊN ĐỀ {String(t.position).padStart(2, '0')}
              </span>
              <h2 className="font-bold text-base">{t.title}</h2>
              <p className="text-xs text-slate-500">
                {t.lessons.length} bài · {t.questions} câu · {t.sets.filter((s) => !s.exam).length} bộ luyện
                · {t.sets.filter((s) => s.exam && s.scope !== 'course_review').length} đề thi
              </p>
            </Link>
            <Meter count={t.lessons.filter(done).length} total={t.lessons.length} />
            <div className="flex justify-between items-center gap-2 font-semibold text-blue-700">
              <Link href={base + '/' + t.id}>Danh sách bài học →</Link>
              {t.lessons.some((l) => l.progress) && (
                <Link href={nextLesson([t])}>Học tiếp →</Link>
              )}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
function TopicView({ topic }: { topic: Topic }) {
  return (
    <>
      <h1 className="text-2xl font-bold">{topic.title}</h1>
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="space-y-3 p-4 sm:px-6">
          <h2 className="font-bold text-base">Danh sách bài học</h2>
          <Meter total={topic.lessons.length} count={topic.lessons.filter(done).length} />
        </div>
        <ol className="divide-y divide-slate-100 border-t border-slate-100">
          {topic.lessons.map((lesson, index) => {
            const complete = done(lesson);
            const started = lesson.progress?.theory || lesson.progress?.practice;
            const status = complete ? 'Đã hoàn thành' : started ? 'Đang học' : 'Chưa học';
            const tone = complete
              ? 'bg-emerald-50 text-emerald-700'
              : started
                ? 'bg-blue-50 text-blue-700'
                : 'bg-slate-100 text-slate-500';
            return (
              <li key={lesson.id}>
                <Link
                  href={base + '/' + topic.id + '/' + lesson.id}
                  className="flex items-center gap-3 px-4 py-3 sm:px-6 hover:bg-blue-50/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-500"
                >
                  <span className={'grid h-9 w-9 shrink-0 place-items-center rounded-xl font-bold ' + tone}>
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="flex flex-1 min-w-0 flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
                    <span className="flex-1 font-semibold">{lesson.title}</span>
                    <span className="flex items-center gap-3 text-xs">
                      <span className="text-slate-500">{lesson.minutes} phút</span>
                      <span className={'inline-flex items-center gap-1 rounded-full px-2 py-1 font-medium ' + tone}>
                        {complete && <CheckCircle2 size={14} aria-hidden />}
                        {status}
                      </span>
                    </span>
                  </span>
                  <ChevronRight size={17} className="shrink-0 text-slate-400" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ol>
        {!topic.lessons.length && <p className="p-4 text-slate-500">Chưa có bài học được xuất bản.</p>}
      </section>
    </>
  );
}
export default function English() {
  const { path = [] } = useParams<{ path?: string[] }>();
  const [, section, id] = path;
  const topicActivity = id === 'thi-online' || id === 'luyen-tap';
  const { user, isAuthLoaded } = useAuth();
  const [data, setData] = useState<{ topics: Topic[]; active: any }>(),
    [error, setError] = useState(''),
    [version, setVersion] = useState(0);
  const refresh = () => setVersion((v) => v + 1);
  useEffect(() => {
    let live = true;
    const scope = section && id && !['thi', 'ket-qua', 'lich-su'].includes(section)
      ? '?' + new URLSearchParams(topicActivity ? { topicId: section } : { topicId: section, lessonId: id })
      : '';
    if (isAuthLoaded)
      api('catalog' + scope)
        .then((d) => {
          if (live) setData(d);
        })
        .catch((e) => setError(e.message));
    return () => {
      live = false;
    };
  }, [user?.id, isAuthLoaded, version, section, id, topicActivity]);
  const topics = data?.topics || [],
    topic = topics.find((t) => t.id === section),
    lesson = topic?.lessons.find((l) => l.id === id);
  const exam = section === 'thi' || section === 'ket-qua';
  const lessonList = topic && !id;
  return (
    <div
      key={user?.id || 'guest'}
      className="max-w-6xl mx-auto p-4 sm:p-6 lg:p-8 text-sm space-y-5 break-words"
    >
      {path.length > 0 && (
        <nav className="flex flex-wrap gap-2 text-blue-700 font-medium">
          <Link href={root}>Học tiếng Anh</Link> / <Link href={base}>Ngữ pháp</Link>
        </nav>
      )}
      {!lessonList && !user && isAuthLoaded && (
        <p className="text-slate-600">Đăng nhập để lưu tiến độ, ôn tập và thi online.</p>
      )}
      {error && <p role="alert">{error}</p>}
      {data?.active && !exam && !lessonList && (!topic || topic.sets.some(s => s.id === data.active.setId && s.scope !== 'course_review' && (!lesson || s.lessonId === lesson.id))) && (
        <Link className={link} href={base + '/ket-qua/' + data.active.id}>
          Tiếp tục thi · {data.active.title}
        </Link>
      )}
      {!data && !error ? (
        'Đang tải…'
      ) : !path.length ? (
        <Hub topics={topics} />
      ) : !data ? null : !section ? (
        <Topics topics={topics} />
      ) : exam && id ? (
        user && <Exam set={topics.flatMap(t => t.sets).find(s => s.id === id && s.exam)} key={id} start={section === 'thi'} id={id} refresh={refresh} />
      ) : section === 'luyen' ? (
        <Practice topics={topics} />
      ) : section === 'so-tay' ? (
        user && <Review topics={topics} />
      ) : section === 'lich-su' ? (
        user && <HistoryList key={id} setId={id} />
      ) : topic && lesson ? (
        <LessonView key={lesson.id} topic={topic} lesson={lesson} refresh={refresh} />
      ) : topic && topicActivity ? (
        <>
          <Link className="text-blue-700 font-medium" href={base + '/' + topic.id}>
            ← Danh sách bài học
          </Link>
          <h1 className="text-2xl font-bold">{topic.title}</h1>
          {id === 'thi-online' ? <ExamCatalogue topic={topic} /> : (
            <Practice key={topic.id} topics={[topic]} sets={topic.sets.filter(s => !s.exam && s.scope !== 'course_review')} refresh={refresh} />
          )}
        </>
      ) : topic && !id ? (
        <TopicView key={topic.id} topic={topic} />
      ) : (
        <Link href={base}>Quay lại danh sách chuyên đề</Link>
      )}
    </div>
  );
}
