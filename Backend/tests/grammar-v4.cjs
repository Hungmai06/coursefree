const assert = require('node:assert/strict');

// Run on the disposable database created by the shared grammar test harness.
module.exports = async ({db,call,learner,ingest}) => {
  const keys = async id => (await call('admin/keys',{id})).entries;
  const pick = ({id,revisionId}) => ({id,revisionId});
  function review(id,mode,selections) {
    return {id,mode,selections,complete:true,confirm:true};
  }
  const open = await keys('exam-source-010');
  const fill = open.find(e=>e.aiReady && e.card.type==='fill_in');
  const conflict = open.find(e=>e.conflict);
  assert.ok(fill && conflict);
  await call('admin/approve-keys',review('exam-source-010','verify',[pick(fill),pick(conflict)]),400);
  assert.equal((await keys('exam-source-010')).find(e=>e.id===fill.id).approved,false);
  const enable = review('exam-source-010','ai',[pick(fill)]);
  await call('admin/approve-keys',enable,403,learner);
  await call('admin/approve-keys',enable);
  const prompt = await call('question/'+fill.id,undefined,200,learner);
  const graded = await call('answer',{...prompt,answer:fill.analysis.proposedAcceptedAnswers[0]},200,learner);
  assert.equal(graded.source,'ai');
  assert.equal(graded.correct,true);

  const id = 'exam-source-086';
  const entries = await keys(id);
  const [first,second,...more] = entries;
  await call('admin/question',{
    ...pick(first),topicId:first.topicId,lessonId:first.lessonId,type:first.card.type,
    stem:first.card.stem, options:first.card.options.map(o=>o.text),key:'',
    displayOnly:true,complete:true,confirm:true,published:true,
  });
  await call('admin/approve-keys',review(id,'verify',[{...pick(second),key:'o2',explanation:'Reviewed'}]));
  await call('admin/approve-keys',review(id,'ai',more.map(pick)));
  const set = (await call('admin/list',{})).sets.find(s=>s.id===id);
  await call('admin/set',{...set,published:true,confirm:true,complete:true,ids:entries.map(e=>e.id),seconds:900});
  const exam = await call('attempt/start',{id},200,learner);
  assert.deepEqual(exam.questions.map(q=>q.id),entries.map(e=>e.id));
  assert.doesNotMatch(JSON.stringify(exam),/"(result|aiKey|explanation|correctOptionIds|analysis|displayAnswer)":/);
  const answers = Object.fromEntries(more.map(e=>[e.id,e.analysis.proposedOptionId]));
  answers[second.id]='o2';
  const result = await call('attempt/submit/'+exam.id,{answers},200,learner);
  assert.equal(result.score,100);
  assert.equal(result.questions[0].result.correct,null);
  assert.equal(result.questions[0].result.key,first.suggestion);
  assert.equal(result.questions[1].result.source,'official');
  assert.equal(result.questions[2].result.source,'ai');
  assert.equal(await db.grammarReview.count({where:{userId:learner,questionId:first.id}}),0);
  const repeat = await ingest('answers');
  assert.equal(repeat.answersUpdated,0);
  assert.ok(repeat.protectedAnswers>=26);
  assert.equal((await keys(id))[1].card.answer.correctOptionIds[0],'o2');
  assert.equal((await call('attempt/view/'+exam.id,{},200,learner)).score,100);
  console.log('PASS V4. Answer patch, OCR conflicts, manual keys, fill-in, AI grading, ungraded, history.');
};
