// Node 22.13+ with a generated SQLite client. Optionally pass a V2 backup to test the upgrade.
const { DatabaseSync } = require('node:sqlite');
const { PrismaClient } = require('@prisma/client');
const { once } = require('node:events');
const { randomUUID } = require('node:crypto');
const { tmpdir } = require('node:os');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const express = require('express');
const v4 = process.argv[2] === '--v4';
const json = fs.readFileSync(process.env.GRAMMAR_JSON || '../Ngu_phap_22_chuyen_de_ALL_IN_ONE_V' + (v4 ? '4' : '3') + '.json');
const temp = fs.mkdtempSync(path.join(tmpdir(), 'grammar-v3-'));
const file = path.join(temp, 'test.db');
const backup = process.argv[v4 ? 3 : 2];
if (backup) fs.copyFileSync(backup, file, fs.constants.COPYFILE_EXCL);
const seed = new DatabaseSync(file);
if (!backup) {
  seed.exec('CREATE TABLE User(id TEXT PRIMARY KEY)');
  seed.exec(fs.readFileSync('prisma/grammar.sqlite.sql', 'utf8'));
}
const learner = randomUUID(), reviewer = randomUUID();
seed.exec(backup
  ? "INSERT INTO User (id,name,email,updatedAt) VALUES ('" + learner + "', 'Test','v3@example.invalid',CURRENT_TIMESTAMP)"
  : "INSERT INTO User (id) VALUES ('" + learner + "')");
seed.close();

const db = global.prisma = new PrismaClient({datasourceUrl:'file:' + file.replaceAll('\\','/')});
const app = express();
app.use(express.json({ limit: '2mb' }));
app.use((req, res, next) => {
  const id = req.get('x-test');
  if (![learner,reviewer].includes(id)) return res.sendStatus(401);
  req.authUser = {id, role: id === reviewer ? 'admin' : 'user'};
  next();
});
app.use(require('../src/routes/grammar').default);
const server = app.listen(0, '127.0.0.1');

async function call(route, body, status = 200, id = reviewer) {
  const res = await fetch('http://127.0.0.1:' + server.address().port + '/' + route, {
    headers: {'Content-Type':'application/json','x-test': id},
    method: body ? 'POST' : 'GET', body: JSON.stringify(body),
  });
  const data = await res.json();
  assert.equal(res.status, status, route + ' ' + (data.error || res.status));
  return data;
}
async function ingest(mode='full') {
  const {token} = await call('admin/import', {action:'begin'});
  const size = 480 * 1024;
  for(let i = 0; i < json.length; i += size) {
    await call('admin/import', {action:'part',token,index:i/size,data:json.subarray(i,i+size).toString('base64')});
  }
  const report = await call('admin/import', {action:'preview',token,mode});
  assert.deepEqual([report.questions,report.exams,report.proposals,report.conflicts],v4 ? [4447,212,3445,30] : [4447,212,949,1]);
  return call('admin/import', {action:'commit',token});
}
async function run() {
  await once(server,'listening');
  const [info] = await db.$queryRawUnsafe('pragma database_list');
  assert.equal(path.resolve(info.file),file);
  const before = await call('catalog',undefined,200,learner);
  const result = await ingest(v4 && backup ? 'answers' : 'full');
  console.log('Import',result);
  if (backup) {
    assert.equal(result.added,0);
    assert.deepEqual(await call('catalog',undefined,200,learner),before);
  } else await call('admin/publish',{confirm:true});
  const list = (await call('admin/list',{})).sets.filter(s=>s.exam);
  assert.equal(list.length,212);
  const stats=await call('admin/answer-stats',{});
  assert.equal(Object.values(stats.counts).reduce((n,s)=>n+s.ai,0),v4 ? 3436 : 947);
  if (v4) {
    assert.equal(stats.totals.ai,3445);
    if(backup && result.answersUpdated) {
      assert.equal(result.answersUpdated,3437);
      assert.deepEqual(result.conflictIds,['sq-111-008']);
    }
    await require('./grammar-v4.cjs')({db,call,learner,ingest});
    return;
  }
  const id = 'exam-source-086';
  const keys = async id => (await call('admin/keys',{id})).entries;
  const exam = await keys(id);
  assert.equal(exam.length,25);
  assert.ok(exam.every(e=>e.eligible && !e.value));
  await call('attempt/start',{id},400,learner);
  const pick = e => ({id:e.id,revisionId:e.revisionId});
  const batch = {id,selections:exam.map(pick),confirm:true,complete:true};
  batch.selections[0].explanation='Reviewed explanation';
  await call('admin/approve-keys',batch,403,learner);
  await call('admin/approve-keys',{...batch,confirm:false},400);
  const conflict = await keys('exam-source-227');
  const mismatch = conflict.find(e=>e.conflict);
  assert.ok(mismatch && !mismatch.eligible);
  await call('admin/approve-keys',{...batch,id:'exam-source-227',
    selections:[pick(conflict.find(e=>e.eligible)),pick(mismatch)]},400);
  assert.ok((await keys('exam-source-227')).every(e=>!e.approved));
  const missing = (await keys('exam-source-036')).find(e=>!e.analysis);
  await call('admin/approve-keys',{...batch,id:'exam-source-036',selections:[pick(missing)]},400);
  await call('admin/approve-keys',{...batch,selections:[pick(exam[0]),pick(mismatch)]},400);
  assert.ok((await keys(id)).every(e=>!e.approved));
  assert.equal((await call('admin/approve-keys',batch)).approved,25);
  await call('admin/approve-keys',batch,400);
  const checked = await keys(id);
  assert.ok(checked.every(e=>e.status==='verified' && e.value && e.card.review.reviewerId===reviewer));
  assert.equal((await ingest()).written,0);
  assert.deepEqual(await keys(id),checked);
  await call('attempt/start',{id},400,learner);
  const set = list.find(e=>e.id===id);
  const publish = {...set,ids:exam.map(e=>e.id),published:true,seconds:1800,complete:true,confirm:true};
  await call('admin/set',{...publish,ids:publish.ids.slice(0,10)},400);
  await call('admin/set',publish);
  const all = (await call('catalog',undefined,200,learner)).topics.flatMap(t=>t.sets).filter(s=>s.exam);
  assert.equal(all.length,list.filter(s=>s.published).length+1);
  const attempt = await call('attempt/start',{id},200,learner);
  assert.deepEqual(attempt.questions.map(e=>e.id),publish.ids);
  assert.doesNotMatch(JSON.stringify(attempt),/"(?:analysis|candidate|correctOptionIds|proposedOptionId|explanation|reviewerId|result|answer)":/);
  const answers = Object.fromEntries(exam.map(e=>[e.id,e.analysis.proposedOptionId]));
  answers[exam[1].id] = exam[1].options.find(o=>o.id!==answers[exam[1].id]).id;
  const graded = await call('attempt/submit/'+attempt.id,{answers},200,learner);
  assert.equal(graded.score,96);
  assert.equal(graded.questions[0].result.explanation,'Reviewed explanation');
  assert.equal(graded.questions[1].result.correct,false);
  assert.ok(graded.questions.every(e=>e.result.key && e.result.explanation));
  const changed = checked[0];
  const replacement = changed.options.find(o=>o.id!==changed.card.answer.correctOptionIds[0]);
  const manual = {
    id:changed.id, revisionId:changed.revisionId, topicId:changed.topicId, lessonId:changed.lessonId,
    stem:changed.card.stem, type:'single_choice', options:changed.card.options.map(o=>o.text),
    key:replacement.id, explanation:'Manual correction', confirm:true, complete:true, published:true,
  };
  await call('admin/question',manual);
  await call('admin/question',manual,400);
  const updated = (await keys(id))[0];
  assert.equal(updated.card.review.previousRevisionId,changed.revisionId);
  assert.equal(updated.card.answer.correctOptionIds[0],replacement.id);
  const previous = await call('attempt/view/'+attempt.id,{},200,learner);
  assert.equal(previous.score,96);
  assert.equal(previous.questions[0].result.explanation,'Reviewed explanation');
  const prompt = await call('question/'+changed.id,undefined,200,learner);
  const answer = await call('answer',{...prompt,answer:replacement.id},200,learner);
  assert.equal(answer.correct,true);
  assert.equal(answer.explanation,'Manual correction');
  const forty = (await call('practice',{mode:'all',count:40},200,learner)).ids;
  assert.equal(forty.length,40);
  const custom = await call('admin/set',{ids:forty, topicId:set.topicId, exam:true, title:'Test 40',
    published:true, seconds:1200});
  for(const count of [30,35,40]) {
    const fixed = count === 40 ? custom : all.find(e=>e._count.items===count);
    const expected = (await keys(fixed.id)).map(e=>e.id);
    const attempt = await call('attempt/start',{id:fixed.id},200,learner);
    assert.deepEqual(attempt.questions.map(q=>q.id),expected);
    const result = await call('attempt/submit/'+attempt.id,{answers:{}},200,learner);
    assert.equal(result.questions.length,count);
  }
  console.log('PASS. Reimport, permissions, bulk and manual review, 25/30/35/40 items, feedback and history.');
}
run().catch(e=>{console.error(e.message.slice(0,450),e.stack.split('\n').slice(-4));process.exitCode=1})
.finally(async()=>{
  server.close();
  await db.$disconnect();
  if (path.dirname(temp)===path.resolve(tmpdir()) && path.basename(temp).startsWith('grammar-v3-'))
    fs.rmSync(temp,{recursive:true,force:true,maxRetries:3});
});
