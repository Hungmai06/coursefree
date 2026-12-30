// Generate from the shared models to keep SQLite development and MySQL in sync.
const fs = require('node:fs');
const source = fs.readFileSync(__dirname + '/schema.prisma', 'utf8');
const large =
  /^(?:.*Json|description|thumbnail|url|image|title|whatYouWillLearn|targetAudience|requirements|faq|materials|introVideoUrl|note|paymentNote|summary|transcript|objective|instruction|sourceTextLayout|prompt|feedbackCorrect|feedbackIncorrect|modelAnswer|explanation|lastAnswer|relativeUrl|originalFilename|examTitle)$/;
const schema = source
  .replace('"sqlite"', '"mysql"')
  .replace('"file:./dev.db"', 'env("DATABASE_URL")')
  .replace(/^(\s*(\w+)\s+String\??)(?=\s|$)/gm, (line, _, key) =>
    large.test(key) ? line + ' @db.LongText' : line,
  );
if (process.argv.includes('--local')) {
  fs.writeFileSync(__dirname + '/schema.mysql-local.prisma', schema
    .replace('provider = "prisma-client-js"', 'provider = "prisma-client-js"\n  output = "../node_modules/.mysql-client"')
    .replace('env("DATABASE_URL")', 'env("MYSQL_DATABASE_URL")'));
} else fs.writeFileSync(__dirname + '/schema.mysql.prisma', schema);
