import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import express from 'express';
import { prisma as db } from '../src/lib/prisma';
import { ADMIN_EMAIL, attachAuthUser, signSession } from '../src/lib/authMiddleware';
import english from '../src/routes/english';
import grammar from '../src/routes/grammar';
import { adapt, commit, inspect } from '../src/grammar/import';
import { optionOrder } from '../src/grammar/content';
import { expire, schedule } from '../src/grammar/learning';
import { Prisma } from '@prisma/client';

async function main() {
  const url = new URL(process.env.DATABASE_URL || '');
  assert.match(url.pathname, /\/[\w]+_test$/);
  assert.equal(url.hostname, '127.0.0.1');
  assert.equal(
    Prisma.dmmf.datamodel.models
      .find((m) => m.name === 'GrammarRevision')
      ?.fields.find((f) => f.name === 'bodyJson')?.type,
    'String',
  );
  assert.equal(
    (await db.$queryRaw<{ name: string }[]>`SELECT DATABASE() AS name`)[0].name,
    url.pathname.slice(1),
  );
  assert.equal(await db.user.count(), 0, 'Use an empty disposable MySQL test database');
  const app = express();
  app.use(express.json({ limit: '2mb' }), attachAuthUser);
  app.use('/api', english);
  app.use('/api/grammar', grammar);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + (server.address() as any).port + '/api/';
  try {
    const user = await db.user.create({ data: { name: 'Learner', email: 'learner@example.test' } });
    const admin = await db.user.create({ data: { name: 'Admin', email: ADMIN_EMAIL } });
    const learner = signSession(user.id),
      owner = signSession(admin.id);
    async function call(path: string, body?: any, token = learner, status = 200) {
      const r = await fetch(base + path, {
        method: body ? 'POST' : 'GET',
        headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await r.json()) as any;
      assert.equal(r.status, status, path + ' ' + JSON.stringify(data).slice(0, 300));
      return data;
    }
    await db.englishModule.create({
      data: {
        id: 'foundation',
        order: 1,
        title: 'Foundation',
        lessons: {
          create: {
            id: 'base',
            order: 1,
            title: 'Base',
            theoryJson: '{}',
            practiceJson: '{}',
            questions: {
              create: {
                id: 'test-fill',
                number: 1,
                prompt: 'Time',
                type: 'fill_blank',
                acceptedAnswersJson: '["7:30"]',
              },
            },
            tests: { create: { id: 'test', order: 1, title: 'Test', questionIdsJson: '["test-fill"]' } },
          },
        },
      },
    });
    assert.equal(
      (
        await call('english/lessons/base/submit-exam', {
          testId: 'test',
          answers: { 'test-fill': '07:30' },
        })
      ).scorePercent,
      100,
    );
    const before = await call('english/roadmap');
    const attempts = await db.englishExamAttempt.findMany();
    assert.equal(before.stats.completedLessons, 1);
    if (['--v5','--v6','--v7','--v8','--v9'].some(v => process.argv.includes(v))) {
      const { testV5 } = await import('./grammar-v5');
      await testV5({ db, call, owner, learner });
      assert.deepEqual(await call('english/roadmap'), before);
      assert.deepEqual(await db.englishExamAttempt.findMany(), attempts);
      assert.equal(await db.user.count(), 2);
      console.log('PASS replacement and foundation regression');
      return;
    }
    const file = readFileSync(process.env.GRAMMAR_JSON || '../Ngu_phap_22_chuyen_de_ALL_IN_ONE_V3.json');
    const input = JSON.parse(file.toString());
    const bad = structuredClone(input);
    bad.exams[0].items[0].questionId = 'unknown';
    assert.throws(() => adapt(bad));
    await call('grammar/admin/list', {}, learner, 403);
    await call('grammar/admin/list', {}, '', 401);
    const ingest = (action: string, extra = {}) =>
      call('grammar/admin/import', { action, ...extra }, owner);
    const { token } = await ingest('begin');
    for (let i = 0; i < file.length; i += 480000)
      await ingest('part', {
        token,
        index: i / 480000,
        data: file.subarray(i, i + 480000).toString('base64'),
      });
    const preview = await ingest('preview', { token });
    assert.equal(preview.questions, 4447);
    assert.equal(preview.duplicates, 10);
    assert.equal(preview.exams, 212);
    assert.equal(preview.answerStatus.source_candidate_unverified, 450);
    assert.equal(preview.answerStatus.ai_analyzed_unverified, 947);
    assert.equal(preview.proposals, 949);
    assert.equal(preview.conflicts, 1);
    assert.equal(preview.answerStatus.source_sample_verified, 3);
    const badKeys = structuredClone(input);
    badKeys.answerKeysByExam[0].entries.pop();
    assert.throws(() => adapt(badKeys));
    assert.equal(preview.practice, 92);
    const result = await ingest('commit', { token });
    assert.equal(result.added + result.skipped, 5159);
    assert.equal((await call('grammar/catalog')).topics.length, 0);
    const publish = await call('grammar/admin/publish', { confirm: true }, owner);
    assert.equal(publish.questions, 288);
    assert.equal(publish.sets, 135);
    const catalog = await call('grammar/catalog');
    assert.equal(catalog.topics.length, 22);
    assert.equal(catalog.topics.flatMap((t: any) => t.lessons).length, 56);
    assert.equal(catalog.topics.flatMap((t: any) => t.sets).filter((s: any) => s.exam).length, 79);
    assert.equal(await db.grammarQuestion.count({ where: { source: true, published: true } }), 0);
    assert.equal((await call('grammar/admin/bank', { filter: 'missing' }, owner)).total, 4156);
    const source = input.questions.find((q: any) => q.origin === 'source_extract');
    await call('grammar/question/' + source.id, undefined, learner, 400);
    await call(
      'grammar/admin/question',
      { ...source, published: true, key: 'o1', options: ['a', 'b'] },
      owner,
      400,
    );
    const lessonId = input.lessons[0].id;
    assert.deepEqual(await call('grammar/lesson/' + lessonId), input.lessons[0].theory);
    assert.ok(!/candidate|answerIndex|metadataJson|revisionId|correctOption/.test(JSON.stringify(catalog)));
    const duplicateKeys = await call('grammar/admin/keys', { id: 'exam-source-089' }, owner);
    const alias = duplicateKeys.entries.find((e: any) => e.originalId === 'sq-089-006');
    const optionTexts = optionOrder(alias.card, alias.originalId).map(
      (id) => alias.card.options.find((o: any) => o.id === id).text,
    );
    assert.deepEqual(
      optionTexts,
      input.questions.find((q: any) => q.id === alias.originalId).options.map((o: any) => o.text),
    );
    const sourceId = 'exam-source-010';
    await call('grammar/admin/keys', { id: sourceId }, learner, 403);
    const keys = await call('grammar/admin/keys', { id: sourceId }, owner);
    assert.equal(keys.entries.length, 30);
    const proposed = keys.entries.find((e: any) => e.status === 'source_candidate_unverified');
    assert.ok(proposed.candidate && !proposed.value);
    assert.equal((await call('grammar/practice/cards', { ids: [proposed.id] })).length, 0);
    await call(
      'grammar/admin/question',
      {
        id: proposed.id,
        topicId: proposed.topicId,
        lessonId: proposed.lessonId,
        type: 'single_choice',
        stem: proposed.card.stem,
        options: ['A', 'B'],
        key: 'o1',
        published: true,
        confirm: true,
        explanation: 'Test',
      },
      owner,
      400,
    );
    await call('grammar/attempt/start', { id: sourceId }, learner, 400);
    await call('grammar/read', { lessonId });
    const { ids } = await call('grammar/practice', { lessonId, count: 20 });
    assert.equal(ids.length, 5);
    const part1 = await call('grammar/practice', { mode: 'all', count: 200 });
    const part2 = await call('grammar/practice', { mode: 'all', count: 200, offset: 200 });
    assert.equal(new Set([...part1.ids, ...part2.ids]).size, 288);
    assert.deepEqual(
      (await call('grammar/practice', { setId: input.practiceSets[0].id, mode: 'all' })).ids,
      input.practiceSets[0].questionIds,
    );
    const q = await call('grammar/question/' + ids[0]);
    assert.ok(!q.answer && !q.explanation);
    assert.equal((await call('grammar/answer', { ...q, answer: 'incorrect' })).correct, false);
    assert.equal((await call('grammar/review', {})).total, 1);
    assert.equal((await call('grammar/practice', { lessonId, mode: 'new' })).ids.length, 4);
    assert.equal((await call('grammar/practice', { lessonId, mode: 'wrong' })).ids.length, 1);
    const cards = await call('grammar/practice/cards', { ids });
    assert.equal(cards.length, 5);
    assert.equal(cards.filter((c: any) => c.result).length, 1);
    assert.equal(cards[0].answer, 'incorrect');
    const now = new Date();
    let review: any = schedule(null, false, now);
    for (const n of [1, 3, 7, 14]) {
      assert.equal(+review.due - +now, n * 86400000);
      review = schedule({ ...review, due: now }, true, now);
    }
    assert.equal(review.stage, 4);
    assert.equal(review.due, null);
    assert.equal(schedule(review, false, now).stage, 0);
    const examId = input.exams[0].id;
    const exam = await call('grammar/attempt/start', { id: examId });
    assert.ok(
      !/correctOption|acceptedAnswer|explanation|result|answerKey|revisionId/.test(JSON.stringify(exam)),
    );
    await call('grammar/answer', { ...q, answer: 'incorrect' }, learner, 400);
    await call('grammar/attempt/view/' + exam.id, {}, owner, 400);
    const answers = Object.fromEntries(
      input.questions
        .filter((q: any) => input.exams[0].items.some((i: any) => i.questionId === q.id))
        .map((q: any) => [q.id, q.answer.correctOptionIds[0] || q.answer.acceptedAnswers[0]]),
    );
    await call('grammar/attempt/save/' + exam.id, { answers, flags: [q.id] });
    assert.deepEqual((await call('grammar/attempt/view/' + exam.id, {})).answers, answers);
    await db.grammarAttempt.update({ where: { id: exam.id }, data: { deadline: new Date(0) } });
    await expire();
    const graded = await call('grammar/attempt/submit/' + exam.id, { answers: {} });
    assert.equal(graded.score, 100);
    assert.ok(graded.questions[0].result.explanation);
    assert.equal((await call('grammar/history')).length, 1);
    const again = await call('grammar/attempt/start', { id: examId });
    assert.notEqual(again.id, exam.id);
    const responses = await Promise.all(
      [1, 2].map(() => call('grammar/attempt/submit/' + again.id, { answers })),
    );
    assert.equal(responses[0].score, 100);
    assert.equal((await call('grammar/history')).length, 2);
    const testInfo = (await call('grammar/catalog')).topics[0].sets.find((s: any) => s.id === examId);
    assert.equal(testInfo.attempts, 2);
    assert.equal(testInfo.best, 100);
    for (const size of [30, 35]) {
      const fixed = input.exams.find((e: any) => e.origin === 'authored' && e.items.length === size);
      const attempt = await call('grammar/attempt/start', { id: fixed.id });
      assert.deepEqual(
        attempt.questions.map((q: any) => q.id),
        fixed.items.map((i: any) => i.questionId),
      );
      await call('grammar/attempt/start', { id: examId }, learner, 400);
      await call('grammar/practice/cards', { ids }, learner, 400);
      const results = await call('grammar/attempt/submit/' + attempt.id, { answers: {} });
      assert.equal(results.questions.filter((q: any) => q.result?.explanation).length, size);
      await call(
        'grammar/admin/set',
        {
          id: fixed.id,
          topicId: fixed.topicId,
          ids: [fixed.items[0].questionId],
          exam: true,
          title: fixed.title,
          seconds: 90,
          published: true,
        },
        owner,
        400,
      );
    }
    assert.equal((await call('grammar/history?setId=' + examId)).length, 2);
    assert.equal((await commit(adapt(input), () => {})).written, 0);
    assert.equal((await call('grammar/catalog')).topics[0].lessons[0].progress.practice, true);
    input.questions[0].stem += ' Updated';
    const update = adapt(input);
    assert.equal((await inspect(update)).summary.updated, 1);
    assert.equal((await commit(update, () => {})).written, 1);
    const protectedQuestion = await call('grammar/question/' + input.questions[0].id, undefined, learner);
    assert.equal(protectedQuestion.stem, JSON.parse(file.toString()).questions[0].stem);
    assert.equal((await call('grammar/attempt/view/' + exam.id, {})).score, 100);
    assert.equal((await commit(adapt(JSON.parse(file.toString())), () => {})).written, 1);
    await call('grammar/admin/publish', { confirm: true }, owner);
    const topicId = input.topics[0].id;
    const random = await call('grammar/admin/random', { topicId, lessonId, count: 50 }, owner);
    assert.equal(random.ids.length, 5);
    const newSet = await call(
      'grammar/admin/set',
      { topicId, ids: random.ids, exam: true, title: 'Test', seconds: 90, published: true },
      owner,
    );
    const lesson = await call('grammar/admin/detail', { id: lessonId, kind: 'lesson' }, owner);
    await call(
      'grammar/admin/lesson',
      { ...lesson, theory: JSON.parse(lesson.theoryJson), published: false },
      owner,
    );
    await call('grammar/attempt/start', { id: newSet.id }, learner, 400);
    assert.equal((await call('grammar/practice', { lessonId })).available, 0);
    await call(
      'grammar/admin/lesson',
      { ...lesson, theory: JSON.parse(lesson.theoryJson), published: true },
      owner,
    );
    // A separately authored 40-item test checks that the room is not limited to the package maximum.
    const fortyIds = part1.ids.slice(0, 40);
    const forty = await call(
      'grammar/admin/set',
      { topicId, ids: fortyIds, exam: true, title: '40 items', seconds: 900, published: true },
      owner,
    );
    const full = await call('grammar/attempt/start', { id: forty.id });
    assert.deepEqual(
      full.questions.map((q: any) => q.id),
      fortyIds,
    );
    await call('grammar/attempt/submit/' + full.id, { answers: {} });
    const reviewed = {
      id: proposed.id,
      topicId: proposed.topicId,
      lessonId: proposed.lessonId,
      type: 'single_choice',
      stem: 'Reviewed fixture',
      options: ['First', 'Second'],
      key: 'o2',
      published: true,
      confirm: true,
      complete: true,
      explanation: 'Reviewed',
    };
    await call('grammar/admin/question', reviewed, owner);
    const revised = (await call('grammar/admin/keys', { id: sourceId }, owner)).entries.find(
      (e: any) => e.id === proposed.id,
    );
    assert.equal(revised.status, 'verified');
    assert.equal(revised.value, 'B. Second');
    const prompt = await call('grammar/question/' + proposed.id);
    assert.ok(!JSON.stringify(prompt).includes('candidate'));
    assert.equal((await call('grammar/answer', { ...prompt, answer: 'o2' })).correct, true);
    await call('grammar/attempt/start', { id: sourceId }, learner, 400);
    assert.deepEqual(await call('english/roadmap'), before);
    assert.deepEqual(await db.englishExamAttempt.findMany(), attempts);
    console.log(
      'PASS import, publish, review, retake, auto-submit, revision history and foundation regression',
    );
  } finally {
    server.close();
  }
}
main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
