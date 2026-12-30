import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { adapt, commit } from '../src/grammar/import';
import { examResult } from '../src/grammar/content';
import type { PrismaClient } from '@prisma/client';

export async function testV5({ db, call, owner, learner }: {
  db: PrismaClient; call: (path: string, body?: any, token?: string, status?: number) => Promise<any>;
  owner: string; learner: string;
}) {
  const v9 = process.argv.includes('--v9');
  const v8 = v9 || process.argv.includes('--v8');
  const v7 = v8 || process.argv.includes('--v7');
  const v6 = v7 || process.argv.includes('--v6');
  const file = readFileSync(process.env.GRAMMAR_JSON || '../Ngu_phap_22_chuyen_de_ALL_IN_ONE_' + (v9 ? 'V9' : v8 ? 'V8' : v7 ? 'V7' : v6 ? 'V6' : 'V5') + '.json');
  const data = JSON.parse(file.toString());
  const plan = adapt(data);
  const total = v8 ? 10252 : 10232;
  const size = v8 ? 4467 : 4457;
  const ungraded = (q:any) => q.solutionFeedback.gradingMode === 'display_only_pending_review' ||
    (v9 && (['sq-077-011','sq-128-015','sq-255-017'].includes(q.id) ||
      q.answer.analysis?.agreesWithOcrCandidate === false ||
      (q.type === 'single_choice' && q.answer.candidate && q.answer.candidate.proposedOptionId !== q.answer.analysis.proposedOptionId) ||
      new Set(q.options.map((o:any)=>o.text.trim().toLowerCase())).size !== q.options.length));
  const assertDisplay = (row:any) => {
    const q = data.questions.find((x:any)=>x.id===row.id);
    const expected = q.questionDisplay.stem;
    if (v9 && /^sq-069-0(0[1-9]|10)$/.test(q.id)) {
      assert.equal(row.stem,expected.slice(0,expected.lastIndexOf(' (')),row.id);
    } else assert.equal(row.stem,expected,row.id);
    assert.deepEqual(row.stem.match(/_+/g),expected.match(/_+/g));
    assert.equal(row.instruction,q.questionDisplay.instruction);
    assert.deepEqual(row.options,q.options);
    assert.equal(row.image,undefined);
    assert.equal(row.targetWord,q.questionDisplay.targetWord);
    assert.doesNotMatch(JSON.stringify(row),/data:image|"(fillPatterns|answerSlots|sourceImage|acceptedAnswers)":/);
    assert.doesNotMatch(JSON.stringify(row),/"(analysisSteps|solutionFeedback|translation|completedSentence|result|aiKey|displayAnswer|explanation)":/);
  };
  if (v6) {
    assert.equal(plan.summary.sourceExams, 133);
    assert.equal(plan.summary.quickChecks, 56);
    const broken = structuredClone(data);
    if (v9) {
      assert.equal(plan.summary.conflicts,37);
      const multi = broken.questions.find((x:any)=>x.answer.answerSlots);
      multi.answer.answerSlots[1].position = 1;
      assert.throws(()=>adapt(broken),/thứ tự đáp án/);
      multi.answer.answerSlots[1].position = 2;
      multi.questionDisplay.stem = multi.stem.replace('_____','');
      assert.throws(()=>adapt(broken),/vị trí trống/);
      multi.questionDisplay.stem = multi.stem;
      multi.questionDisplay.sourceImage = {};
      assert.throws(()=>adapt(broken),/vị trí trống/);
      delete multi.questionDisplay.sourceImage;
    }
    broken.topics[0].examView.sourceExamIds.pop();
    assert.throws(() => adapt(broken), /sourceExamIds/);
    broken.topics = data.topics;
    broken.examCatalogue.topics[0].sourceExams[0].questionCount--;
    assert.throws(() => adapt(broken), /danh mục/);
  }
  const admin = (action: string, body: any, status = 200) => call('grammar/admin/' + action, body, owner, status);
  const api = (path: string, body?: any, status = 200) => call('grammar/' + path, body, learner, status);
  const { token } = await admin('import', { action: 'begin' });
  for (let i = 0; i < file.length; i += 480000)
    await admin('import', { token, action: 'part', index: i / 480000, data: file.subarray(i, i+480000).toString('base64') });
  const preview = await admin('import', { token, action: 'preview', mode: 'replace' });
  assert.equal(preview.displayAnswers, size);
  assert.equal(preview.aiKeys, v9 ? 4176 : v8 ? 3362 : 3349);
  await admin('import', { token, action: 'commit' }, 400);
  assert.equal(await db.grammarQuestion.count(), 0);
  const first = await admin('import', { token, action: 'commit', confirmReplace: true });
  assert.equal(first.added, total);
  assert.equal(first.removed.total, 0);
  const bad = structuredClone(data);
  bad.practiceSets[0].questionIds[0] = data.practiceSets[1].questionIds[0];
  assert.throws(() => adapt(bad), /sai phạm vi/);
  bad.practiceSets = data.practiceSets;
  bad.questions[0].answer.displayAnswer.texts = [];
  assert.throws(() => adapt(bad));
  const sets = await db.grammarSet.findMany({ include: { items: { orderBy: { position: 'asc' } } } });
  assert.equal(sets.length, 304);
  for (const s of [...data.practiceSets, ...data.exams]) {
    const row = sets.find(r => r.id === s.id)!;
    assert.equal(row.topicId, s.topicId);
    assert.equal(row.lessonId, s.lessonId);
    assert.deepEqual(row.items.map(i => i.questionId), s.questionIds || s.items.map((i:any) => i.questionId));
    if (s.items) assert.equal(row.items.length, s.itemCount);
  }
  const cards = await db.grammarQuestion.findMany({ include: { revision: true } });
  const byId = new Map(cards.map(row => [row.id, JSON.parse(row.revision.bodyJson)]));
  for (const q of data.questions) {
    const card = byId.get(q.id);
    assert.deepEqual(card.answer, q.answer);
    const result = examResult(card, '');
    if (v7) {
      const f = q.solutionFeedback;
      assert.deepEqual(card.solutionFeedback, f);
      assert.ok(result.key?.includes(f.correctAnswerText) || q.answer.displayAnswer.texts.every((t:string) => result.key?.includes(t)),q.id);
      assert.equal(result.explanation,f.whyCorrect);
      assert.equal(result.knowledge,f.ruleTitle);
      assert.equal(result.sentence,f.completedSentence || undefined);
      assert.equal(result.answerFeedback,f.inputFeedback.blank);
      assert.ok(result.formula && result.mistakes.length);
      if (card.options.length >= 2) for (const option of f.optionFeedback) {
        const choice = examResult(card,option.optionId);
        assert.equal(choice.answerFeedback,option.reason,q.id);
        assert.ok(choice.studentAnswer.includes(option.text) || choice.studentAnswer.includes(card.options.find((o:any)=>o.id===option.optionId).text),q.id);
      }
    } else for (const part of [...q.answer.displayAnswer.labels, ...q.answer.displayAnswer.texts])
      assert.ok(result.key?.includes(part), q.id);
    if (v8) {
      assert.deepEqual(result.analysisSteps, q.solutionFeedback.analysisSteps);
      assert.equal(result.translation, q.translation || undefined);
      assert.equal(result.correct, ungraded(q) ? null : false);
      if (v9 && q.type === 'fill_in') {
        for (const text of (q.answer.aiKey || q.answer).acceptedAnswers)
          assert.equal(examResult(card,text).correct,ungraded(q) ? null : true,q.id);
        if (q.answer.answerSlots) {
          const slots=q.answer.answerSlots;
          for (const left of slots[0].acceptedAnswers) for (const right of slots[1].acceptedAnswers) {
            assert.equal(examResult(card,left.toUpperCase()+' ... '+right).correct,true,q.id);
          }
          assert.equal(examResult(card,' ... '+slots[1].acceptedAnswers[0]).correct,false);
        }
      }
      if (q.answer.analysis) assert.equal(result.source, 'ai');
    } else if (q.answer.aiKey) assert.equal(result.correct, v6 ? false : null);
    if (v6 && q.answer.analysis && !q.answer.aiKey) assert.equal(result.correct, null);
  }
  console.log('PASS',size,'display answers and all',plan.items.length,'ordered items');
  if (v8) {
    for (const s of data.practiceSets) {
      const run = await api('practice',{ topicIds:[s.topicId],lessonId:s.lessonId,setId:s.id,mode:'all' });
      assert.deepEqual(run.ids,s.questionIds);
      for(let i=0;i<run.ids.length;i+=60) {
        const slice=run.ids.slice(i,i+60);
        const rows=await api('practice/cards',{ids:slice});
        assert.deepEqual(rows.map((x:any)=>x.id),slice);
        rows.forEach(assertDisplay);
      }
    }
    console.log('PASS all 92 practice sets');
  }
  if (v6) {
    assert.equal(first.autoPublished,true);
    assert.equal(first.missing,v9 ? 57 : v8 ? 1015 : 817);
    assert.ok(cards.every(row => row.published && row.approved));
    assert.ok(sets.every(row => row.published));
    assert.deepEqual(await admin('source-queue',{}),[]);
  } else {
    const published = await admin('publish', { confirm: true });
    assert.equal(published.questions, 288);
    assert.equal(published.sets, 135);
  }
  const catalog = await api('catalog');
  assert.equal(catalog.topics.length, 22);
  if (v6) {
    assert.doesNotMatch(JSON.stringify(catalog), /"(metadataJson|answerIndex|displayAnswer|aiKey|itemsJson|stem)":/);
    for (const t of data.topics) {
      const list = catalog.topics.find((topic:any) => topic.id === t.id).sets.filter((s:any) => s.exam);
      assert.deepEqual(list.map((s:any) => s.id), t.examView.examIds);
      for (const s of list) {
        assert.equal(s.canStart,true);
        const original = data.exams.find((x:any) => x.id === s.id);
        assert.equal(s.seconds,original.durationSeconds ?? original.items.length * 60);
      }
      const sources = list.filter((s:any) => s.section === 'source_exams');
      assert.deepEqual(sources.map((s:any) => s.id), t.examView.sourceExamIds);
      assert.equal(sources.reduce((n:number,s:any) => n + s._count.items,0),t.examView.sourceQuestionOccurrences);
    }
    assert.equal(catalog.topics.flatMap((t:any) => t.sets).length,304);
    await api('admin/source-queue',{},403);
    console.log('PASS 133 active source exams, metadata only and ordered catalogue');
  }
  for (const l of data.lessons) {
    const path = 'catalog?topicId=' + l.topicId + '&lessonId=' + l.id;
    const scoped = (await api(path)).topics.flatMap((t:any) => t.sets);
    if (v6) assert.deepEqual(scoped.filter((s:any) => s.exam).map((s:any) => s.id), l.examView.examIds);
    else assert.equal(scoped.length, 2);
    assert.ok(scoped.every((s:any) => s.topicId === l.topicId && s.lessonId === l.id && s.scope === 'lesson'));
  }
  const { topicId, lessonId, id: setId } = data.practiceSets[0];
  const query = { topicIds: [topicId], lessonId, setId, count: 1 };
  await api('practice', { ...query, topicIds:['grammar-t02'] }, 400);
  await api('practice', { ...query, setId:data.practiceSets[1].id }, 400);
  const { ids } = await api('practice', query);
  assert.deepEqual(ids, data.practiceSets[0].questionIds);
  await api('read', { lessonId });
  const [card] = await api('practice/cards', { ids });
  const correct = byId.get(card.id).answer.correctOptionIds[0];
  const answer = (value:string) => api('answer', { id:card.id, version:card.version, answer:value });
  assert.doesNotMatch(JSON.stringify(card), /"(solutionFeedback|whyCorrect|optionFeedback|lessonNotes|explanation|aiKey)":/);
  assert.equal((await answer('wrong')).correct,false);
  assert.equal((await api('review',{mode:'wrong'})).total,1);
  const review = await db.grammarReview.findFirstOrThrow({where:{questionId:card.id}});
  assert.ok(review.due && review.due > new Date());
  await db.grammarReview.updateMany({where:{questionId:card.id},data:{due:new Date(0)}});
  assert.equal((await api('review',{mode:'due'})).total,1);
  assert.equal((await answer(correct)).correct,true);
  assert.equal((await db.grammarReview.findFirstOrThrow({where:{questionId:card.id}})).stage,1);
  await api('attempt/start',{id:'exam-topic-grammar-t01',topicId,lessonId},400);
  await api('attempt/start',{id:data.exams[1].id,topicId,lessonId},400);
  const mini = await api('attempt/start',{id:data.exams[0].id,topicId,lessonId});
  await api('attempt/save/'+mini.id,{answers:{[card.id]:correct}});
  const attempt = await db.grammarAttempt.findUniqueOrThrow({where:{id:mini.id}});
  await assert.rejects(commit(plan, n => { if (n > 800) throw new Error('rollback test'); }),/rollback test/);
  assert.deepEqual(await db.grammarAttempt.findUnique({where:{id:mini.id}}),attempt);
  assert.equal(await db.grammarQuestion.count(),size);
  assert.equal(await db.grammarSet.count({where:{published:true}}),v6 ? 304 : 135);
  console.log('PASS scope, practice, smart review, rollback');
  if (v6) {
    await db.grammarQuestion.updateMany({where:{id:card.id},data:{published:false}});
    await db.grammarSet.updateMany({where:{id:'exam-source-039'},data:{published:false,seconds:null}});
  }
  const again:any = await commit(plan,()=>{});
  assert.equal(again.skipped,0);
  assert.equal(again.removed.total,total);
  assert.equal(again.added,total);
  assert.equal(again.archived,0);
  const backup = JSON.parse(gunzipSync(readFileSync('prisma/grammar-backups/'+again.backup)).toString());
  assert.equal(backup.grammarAttempt[0].id,mini.id);
  assert.equal((await api('attempt/view/'+mini.id,{})).answers[card.id],correct);
  assert.equal((await db.grammarProgress.findFirstOrThrow()).practice,true);
  assert.equal((await db.grammarReview.findFirstOrThrow()).stage,1);
  await api('attempt/submit/'+mini.id,{answers:{[card.id]:correct}});
  if (v6) {
    assert.equal(await db.grammarQuestion.count({where:{published:true,approved:true}}),size);
    assert.equal(await db.grammarSet.count({where:{published:true}}),304);
    if (v7) {
      const practice = await api('practice/cards',{ids});
      const [first] = practice;
      const option = await api('answer',{...first,answer:'o1'});
      assert.equal(option.studentAnswer,'A. having');
      assert.equal(option.answerFeedback,byId.get(first.id).solutionFeedback.optionFeedback[0].reason);
      const fill = practice[4];
      const f = byId.get(fill.id).solutionFeedback;
      for (const [answer,expected] of [['  StuDYS. ',f.inputFeedback.knownMistakes[2].reason],
        ['other',f.whyIncorrectDefault],['studies',undefined]]) {
        const r = await api('answer',{...fill,answer});
        assert.equal(r.answerFeedback,expected);
        assert.equal(r.explanation,f.whyCorrect);
        assert.equal(r.correct,answer==='studies');
      }
      const ref = await db.grammarQuestion.findUniqueOrThrow({ where: { id: 'sq-107-009' } });
      const feedback = await api('answer', { id: ref.id, version: ref.revisionId, answer: 'Participating.' });
      assert.equal(feedback.correct, v9 ? false : null);
      assert.equal(feedback.answerFeedback, byId.get(ref.id).solutionFeedback.inputFeedback.knownMistakes[1].reason);
      const saved = (await api('review',{mode:'wrong'})).rows.find((r:any) => r.id===fill.id);
      assert.equal(saved.result.explanation,f.whyCorrect);
      assert.equal(saved.result.studentAnswer,'studies');
      const history = await api('attempt/view/'+mini.id,{});
      assert.equal(history.questions[0].result.correct,true);
      assert.equal(history.questions[0].result.studentAnswer,'B. has');
      assert.ok(history.questions[0].result.explanation);
      console.log('PASS practice, known mistakes, fallback, correct answers, review and exam history');
    }
    const stats = await admin('answer-stats',{});
    assert.equal(stats.totals.aiGrading,v9 ? 4119 : v8 ? 3162 : 3349);
    let sources = 0, questions = 0;
    for (const s of data.exams.filter((x:any) => v8 || x.origin === 'source_extract')) {
      const run = await api('attempt/start',{id:s.id,topicId:s.topicId,lessonId:s.lessonId});
      assert.deepEqual(run.questions.map((x:any) => x.id),s.items.map((i:any) => i.questionId));
      assert.doesNotMatch(JSON.stringify(run),/"(result|aiKey|explanation|correctOptionIds|analysis|displayAnswer)":/);
      if (v7) assert.doesNotMatch(JSON.stringify(run),/"(solutionFeedback|lessonNotes|whyCorrect|explanation|ruleTitle|knownMistakes|optionFeedback|correctAnswerText)":/);
      if (v8) run.questions.forEach(assertDisplay);
      const answers:Record<string,string> = {};
      let scored = 0;
      for (const item of s.items) {
        const answer = byId.get(item.questionId).answer;
        const key = answer.aiKey ?? answer;
        const value = key.correctOptionIds[0] || key.acceptedAnswers[0];
        if (value && (!v8 || !ungraded(byId.get(item.questionId)))) scored++;
        answers[item.questionId] = value || 'ungraded';
      }
      const result = await api('attempt/submit/'+run.id,{answers});
      assert.equal(result.score,scored ? 100 : null,s.id);
      assert.equal(result.questions.filter((q:any)=>q.result.correct === null).length,s.itemCount - scored);
      assert.ok(result.questions.every((q:any)=>q.result.key && q.result.correct !== false));
      if (v7) for (const q of result.questions) {
        assert.equal(q.result.explanation,byId.get(q.id).solutionFeedback.whyCorrect);
        assert.ok(q.result.studentAnswer && q.result.formula && q.result.knowledge && q.result.mistakes.length);
      }
      sources++;
      questions+=s.itemCount;
    }
    assert.equal(sources,v8 ? 212 : 133);
    assert.equal(questions,v8 ? 4055 : 3439);
    assert.equal(await db.grammarReview.count({where:{question:{missing:true}}}),0);
    if (v9) {
      for (const [id,value] of [['sq-039-004',"do not ... go"],['sq-068-003','Have ... been watered'],
        ['sq-082-004','have ... done'],['sq-107-005','Has ... studied'],['sq-107-005','Has ... been studying'],
        ['sq-098-010','were ... repainting'],['sq-096-012','Ø ... the']]) {
        const [prompt]=await api('practice/cards',{ids:[id]});
        assertDisplay(prompt);
        assert.equal((await api('answer',{...prompt,answer:value})).correct,true,id);
        assert.equal((await api('answer',{...prompt,answer:value.split(' ... ').reverse().join(' ... ')})).correct,false,id);
      }
      console.log('PASS V9 multiple answers, multiple blanks, target words and text-only prompts');
    }
    if (v8) {
      const q = byId.get(v9 ? 'sq-010-009' : 'sq-010-008');
      const {rows} = await admin('bank', {topicId:q.topicId, filter:v9 ? 'missing' : 'format',search:q.id});
      const old = rows.find((r:any) => r.id === q.id);
      assert.equal(old.card.questionDisplay.mode, v9 ? 'text' : 'needs_review');
      const updated = await admin('question', {
        id:q.id, revisionId:old.revisionId, topicId:q.topicId, lessonId:q.lessonId,
        type:'single_choice', stem:'She _____ here.', options:['works','work'], key:'o1',
        instruction:'Chọn đáp án.', explanation:'Chủ ngữ She đi với works.', translation:'Cô ấy làm ở đây.',
        manualFeedback:{analysisSteps:[{label:'Chủ ngữ',value:'She'}],reasons:['Đúng','Thiếu s'],sentence:'She works here.'},
        confirm:true, complete:true, published:true,
      });
      const [prompt] = await api('practice/cards',{ids:[q.id]});
      assert.equal(prompt.stem,'She _____ here.');
      assert.equal(prompt.needsReview,false);
      const feedback = await api('answer',{id:q.id,version:updated.revisionId,answer:'o2'});
      assert.equal(feedback.correct,false);
      assert.equal(feedback.answerFeedback,'Thiếu s');
      assert.equal(feedback.translation,'Cô ấy làm ở đây.');
      assert.equal(feedback.analysisSteps[0].value,'She');
      assert.equal(feedback.source,'official');
    }
    console.log('PASS automatic publication, exams',sources,'questions',questions,'grading and ungraded exclusions');
    return;
  }
  const id = 'exam-source-086';
  const {entries} = await admin('keys',{id});
  const [one,two,...others] = entries;
  const pick = (e:any) => ({ id:e.id, revisionId:e.revisionId });
  const confirm = { confirm:true,complete:true };
  await admin('question',{...pick(one),topicId:one.topicId,lessonId:one.lessonId,type:one.card.type,
    stem:one.card.stem,options:one.card.options.map((o:any)=>o.text),key:'',displayOnly:true,...confirm,published:true});
  const override = two.analysis.proposedOptionId === 'o2' ? 'o1' : 'o2';
  await admin('approve-keys',{id,...confirm,mode:'verify',selections:[{...pick(two),key:override}]});
  const bulk = {id,...confirm,mode:'ai',selections:others.map(pick)};
  await api('admin/approve-keys',bulk,403);
  await admin('approve-keys',bulk);
  const set = sets.find(s=>s.id===id)!;
  await admin('set',{...set,...confirm,published:true,ids:entries.map((e:any)=>e.id),seconds:900});
  const exam = await api('attempt/start',{id,topicId:set.topicId,lessonId:set.lessonId});
  assert.deepEqual(exam.questions.map((q:any)=>q.id),entries.map((e:any)=>e.id));
  assert.doesNotMatch(JSON.stringify(exam),/"(result|aiKey|explanation|correctOptionIds|analysis|displayAnswer)":/);
  const answers = Object.fromEntries(others.map((e:any)=>[e.id,e.analysis.proposedOptionId]));
  answers[two.id]=override;
  const result = await api('attempt/submit/'+exam.id,{answers});
  assert.equal(result.score,100);
  assert.equal(result.questions[0].result.correct,null);
  assert.ok(result.questions[0].result.key.includes(one.suggestion));
  assert.equal(result.questions[1].result.source,'official');
  assert.ok(result.questions[1].result.key.includes(two.options.find((o:any)=>o.id===override).text));
  assert.equal(result.questions[2].result.source,'ai');
  assert.equal(await db.grammarReview.count({where:{questionId:one.id}}),0);
  const fillSet = 'exam-source-010';
  const fill = (await admin('keys',{id:fillSet})).entries.find((e:any)=>e.aiReady && e.card.type==='fill_in');
  await admin('approve-keys',{id:fillSet,...confirm,mode:'ai',selections:[pick(fill)]});
  const prompt = await api('question/'+fill.id);
  assert.equal((await api('answer',{...prompt,answer:fill.card.answer.aiKey.acceptedAnswers[0]})).correct,true);
  console.log('PASS AI, manual precedence, ungraded questions, full exam and submission');
}
