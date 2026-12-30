// Run from Backend with Node 22.13+ and the default SQLite Prisma client.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { gunzipSync } = require('node:zlib');
const { PrismaClient } = require('@prisma/client');

async function run() {
  const dir = fs.mkdtempSync(path.join(tmpdir(), 'grammar-v9-'));
  const file = path.join(dir, 'test.db');
  const db = global.prisma = new PrismaClient({ datasourceUrl: 'file:' + file.replaceAll('\\', '/') });
  try {
    const seed = new DatabaseSync(file);
    try {
      seed.exec("CREATE TABLE User(id TEXT PRIMARY KEY); INSERT INTO User VALUES ('learner');");
      seed.exec(fs.readFileSync('prisma/grammar.sqlite.sql', 'utf8'));
    } finally {
      seed.close();
    }
    const { prisma } = require('../src/lib/prisma');
    assert.equal(prisma, db);
    const [info] = await db.$queryRaw`PRAGMA database_list`;
    assert.equal(path.resolve(info.file), file);
    const { adapt, inspect, commit } = require('../src/grammar/import');
    const plan = adapt(JSON.parse(fs.readFileSync(process.env.GRAMMAR_JSON ||
      '../Ngu_phap_22_chuyen_de_ALL_IN_ONE_V9.json', 'utf8')));
    const lesson = plan.rows.grammarLesson[0];
    await db.grammarTopic.create({ data: plan.rows.grammarTopic.find(t => t.id === lesson.topicId) });
    await db.grammarLesson.create({ data: lesson });
    const progress = await db.grammarProgress.create({
      data: { userId: 'learner', lessonId: lesson.id, theory: true },
    });
    const preview = await inspect(plan);
    assert.equal(preview.summary.questions, 4467);
    const result = await commit(plan, () => {});
    assert.match(result.backup, /^english-grammar-22-[0-9a-f-]+\.json\.gz$/);
    const backup = path.join('prisma/grammar-backups', result.backup);
    try {
      const rows = JSON.parse(gunzipSync(fs.readFileSync(backup)));
      assert.equal(Object.keys(rows).length, 10);
      assert.equal(rows.grammarProgress[0].lessonId, lesson.id);
      assert.deepEqual(await db.grammarProgress.findMany(), [progress]);
      assert.equal(await db.grammarTopic.count(), 22);
      assert.equal(await db.grammarQuestion.count(), 4467);
      assert.equal(result.written, preview.summary.added);
      assert.deepEqual(await db.$queryRaw`PRAGMA foreign_key_check`, []);
      console.log('PASS SQLite V9 import, verified backup, lesson history and foreign keys', result.inserted);
    } finally {
      fs.unlinkSync(backup);
    }
  } finally {
    await db.$disconnect();
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });
