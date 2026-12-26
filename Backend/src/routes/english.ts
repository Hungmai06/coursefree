import { Router, Request, Response } from 'express';
import multer from 'multer';
import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import { prisma } from '../lib/prisma';
import { AuthedRequest, requireAuth, requireAdmin } from '../lib/authMiddleware';
import { UPLOADS_ROOT } from '../lib/storage';

const router = Router();

const ENGLISH_AUDIO_DIR = path.join(UPLOADS_ROOT, 'english', 'audio');
const ENGLISH_IMAGE_DIR = path.join(UPLOADS_ROOT, 'english', 'images');

function ensureEnglishAssetDirs() {
  if (!fs.existsSync(ENGLISH_AUDIO_DIR)) fs.mkdirSync(ENGLISH_AUDIO_DIR, { recursive: true });
  if (!fs.existsSync(ENGLISH_IMAGE_DIR)) fs.mkdirSync(ENGLISH_IMAGE_DIR, { recursive: true });
}

const uploadJsonMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 120 * 1024 * 1024, // 120MB
    files: 1,
  },
});

function normalizeFillBlank(val: string): string {
  let s = String(val || '')
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .replace(/\s+/g, ' ')
    .replace(/[.?!]+$/g, '')
    .trim();

  // For time H:MM normalize leading 0 in hour (e.g. 07:30 -> 7:30)
  if (/^0\d:\d{2}$/.test(s)) {
    s = s.slice(1);
  }
  return s;
}

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function sanitizeFileName(name: string, fallbackExt: string): string {
  const base = path.basename(name || '').replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!base) return `asset_${Date.now()}.${fallbackExt}`;
  return base;
}

// ==========================================
// 1. ADMIN: IMPORT V4-NATIVE JSON
// ==========================================
router.post('/admin/english/import', requireAdmin, (req: Request, res: Response) => {
  uploadJsonMiddleware.single('file')(req, res, async (err: any) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'File JSON không hợp lệ hoặc vượt quá 120MB' });
    }

    try {
      let data: any = null;
      if (req.file?.buffer) {
        data = JSON.parse(req.file.buffer.toString('utf-8'));
      } else if (req.body?.useServerFile) {
        const candidates = [
          path.resolve(__dirname, '../../../lay-goc-tieng-anh-khoahocfree-v4-native.json'),
          path.resolve(__dirname, '../../lay-goc-tieng-anh-khoahocfree-v4-native.json'),
          path.resolve(process.cwd(), 'lay-goc-tieng-anh-khoahocfree-v4-native.json'),
          path.resolve(process.cwd(), '../lay-goc-tieng-anh-khoahocfree-v4-native.json'),
          'D:/lay-goc-tieng-anh-khoahocfree-v4-native.json',
        ];
        const foundPath = candidates.find((p) => fs.existsSync(p));
        if (!foundPath) {
          return res.status(404).json({
            error:
              'Không tìm thấy file lay-goc-tieng-anh-khoahocfree-v4-native.json trên server. Vui lòng chọn file từ máy tính.',
          });
        }
        data = JSON.parse(fs.readFileSync(foundPath, 'utf-8'));
      } else {
        return res.status(400).json({ error: 'Vui lòng chọn file JSON để import' });
      }

      if (!data || !Array.isArray(data.lessons) || data.lessons.length === 0) {
        return res.status(400).json({
          error: 'File JSON không hợp lệ (thiếu danh sách lessons).',
        });
      }

      const summary = await runFullEnglishImport(data);
      return res.json({ success: true, summary });
    } catch (e: any) {
      console.error('Import English JSON error:', e);
      return res.status(500).json({ error: e?.message || 'Lỗi khi import dữ liệu Lấy gốc tiếng Anh' });
    }
  });
});

// Helper dùng chung cho cả import 1 lần và import theo từng mảnh (chunked)
async function runFullEnglishImport(data: any) {
      const modulesList: any[] =
        Array.isArray(data.modules) && data.modules.length > 0
          ? data.modules
          : Array.from(
              new Map(
                data.lessons.map((l: any, idx: number) => {
                  const mid = String(l.moduleId || 'm01');
                  return [
                    mid,
                    {
                      id: mid,
                      title: String(l.moduleTitle || `Chương ${idx + 1}`),
                      order: Number(l.moduleOrder) || idx + 1,
                    },
                  ];
                })
              ).values()
            );

      ensureEnglishAssetDirs();

      // 1) Giải mã & lưu toàn bộ assets (audio MP3 + images) ra ổ cứng, kiểm tra SHA256 chống trùng lặp
      const assets = Array.isArray(data.assets) ? data.assets : [];
      const existingAssets = await prisma.englishAsset.findMany({
        select: { id: true, sha256: true, relativeUrl: true },
      });
      const existingAssetMap = new Map(existingAssets.map((a) => [a.id, a]));

      let audioSaved = 0;
      let imageSaved = 0;
      let assetsSkipped = 0;

      for (const asset of assets) {
        if (!asset?.id || !asset?.dataBase64) continue;
        const isAudio = String(asset.mimeType || '').startsWith('audio/');
        const ext = isAudio ? 'mp3' : String(asset.mimeType || '').includes('png') ? 'png' : 'jpg';
        const targetDir = isAudio ? ENGLISH_AUDIO_DIR : ENGLISH_IMAGE_DIR;
        const subFolder = isAudio ? 'audio' : 'images';
        const fileName = sanitizeFileName(asset.suggestedFileName || `${asset.id}.${ext}`, ext);
        const filePath = path.join(targetDir, fileName);
        const relativeUrl = `/uploads/english/${subFolder}/${fileName}`;

        const prev = existingAssetMap.get(asset.id);
        if (prev && prev.sha256 === asset.sha256 && fs.existsSync(filePath)) {
          // Cập nhật transcript/metadata nếu có mà không ghi lại file MP3
          await prisma.englishAsset.update({
            where: { id: String(asset.id) },
            data: {
              durationSeconds: typeof asset.durationSeconds === 'number' ? asset.durationSeconds : null,
              voice: asset.voice ? String(asset.voice) : null,
              transcript: asset.transcript ? String(asset.transcript) : null,
              transcriptVisibility: asset.transcriptVisibility
                ? String(asset.transcriptVisibility)
                : null,
            },
          });
          assetsSkipped++;
          continue;
        }

        const buffer = Buffer.from(asset.dataBase64, 'base64');
        const actualSha256 = crypto.createHash('sha256').update(buffer).digest('hex');
        if (asset.sha256 && actualSha256 !== asset.sha256) {
          console.warn(`Asset ${asset.id} SHA256 mismatch, skipping`);
          continue;
        }

        fs.writeFileSync(filePath, buffer);
        await prisma.englishAsset.upsert({
          where: { id: String(asset.id) },
          update: {
            mimeType: String(asset.mimeType || 'application/octet-stream'),
            sizeBytes: buffer.length,
            sha256: actualSha256,
            relativeUrl,
            originalFilename: asset.originalFilename ? String(asset.originalFilename) : null,
            origin: asset.origin ? String(asset.origin) : null,
            durationSeconds: typeof asset.durationSeconds === 'number' ? asset.durationSeconds : null,
            voice: asset.voice ? String(asset.voice) : null,
            transcript: asset.transcript ? String(asset.transcript) : null,
            transcriptVisibility: asset.transcriptVisibility
              ? String(asset.transcriptVisibility)
              : null,
          },
          create: {
            id: String(asset.id),
            mimeType: String(asset.mimeType || 'application/octet-stream'),
            sizeBytes: buffer.length,
            sha256: actualSha256,
            relativeUrl,
            originalFilename: asset.originalFilename ? String(asset.originalFilename) : null,
            origin: asset.origin ? String(asset.origin) : null,
            durationSeconds: typeof asset.durationSeconds === 'number' ? asset.durationSeconds : null,
            voice: asset.voice ? String(asset.voice) : null,
            transcript: asset.transcript ? String(asset.transcript) : null,
            transcriptVisibility: asset.transcriptVisibility
              ? String(asset.transcriptVisibility)
              : null,
          },
        });

        if (isAudio) audioSaved++;
        else imageSaved++;
      }

      // 2) Upsert modules, lessons, practice & exam groups/questions, tests — GIỮ NGUYÊN lịch sử học & thi của người dùng
      const existingLessons = await prisma.englishLesson.findMany({ select: { id: true } });
      const existingLessonIds = new Set(existingLessons.map((l) => l.id));

      let lessonsCreated = 0;
      let lessonsUpdated = 0;
      let practiceQuestionsTotal = 0;
      let examTestsTotal = 0;
      let examQuestionsTotal = 0;

      await prisma.$transaction(
        async (tx) => {
          for (const mod of modulesList) {
            await tx.englishModule.upsert({
              where: { id: String(mod.id) },
              update: {
                title: String(mod.title || ''),
                order: Number(mod.order) || 1,
              },
              create: {
                id: String(mod.id),
                title: String(mod.title || ''),
                order: Number(mod.order) || 1,
              },
            });
          }

          for (let idx = 0; idx < data.lessons.length; idx++) {
            const lesson = data.lessons[idx];
            const lessonId = String(lesson.id || `u_${idx + 1}`);
            if (existingLessonIds.has(lessonId)) lessonsUpdated++;
            else lessonsCreated++;

            const theoryPayload = lesson.theory || { pages: [], sections: [] };
            const practicePayload = {
              title: lesson.practice?.title || 'Bài tập thực hành',
              mode: lesson.practice?.mode || 'interactive',
              sourceActivities: lesson.practice?.sourceActivities || [],
              note: lesson.practice?.note || null,
            };

            const firstTest = Array.isArray(lesson.exam?.tests) ? lesson.exam.tests[0] : null;

            await tx.englishLesson.upsert({
              where: { id: lessonId },
              update: {
                moduleId: String(lesson.moduleId || modulesList[0]?.id || 'm01'),
                order: Number(lesson.order) || idx + 1,
                title: String(lesson.title || `Bài ${idx + 1}`),
                objective: lesson.objective ? String(lesson.objective) : null,
                estimatedMinutes: Number(lesson.estimatedMinutes) || 15,
                theoryJson: JSON.stringify(theoryPayload),
                practiceJson: JSON.stringify(practicePayload),
                examTitle: lesson.exam?.title ? String(lesson.exam.title) : 'Kiểm tra cuối bài',
                durationMinutes: Number(firstTest?.durationMinutes || lesson.exam?.durationMinutes) || 10,
                passPercent: Number(firstTest?.passPercent || lesson.exam?.passPercent) || 80,
              },
              create: {
                id: lessonId,
                moduleId: String(lesson.moduleId || modulesList[0]?.id || 'm01'),
                order: Number(lesson.order) || idx + 1,
                title: String(lesson.title || `Bài ${idx + 1}`),
                objective: lesson.objective ? String(lesson.objective) : null,
                estimatedMinutes: Number(lesson.estimatedMinutes) || 15,
                isPublished: true,
                theoryJson: JSON.stringify(theoryPayload),
                practiceJson: JSON.stringify(practicePayload),
                examTitle: lesson.exam?.title ? String(lesson.exam.title) : 'Kiểm tra cuối bài',
                durationMinutes: Number(firstTest?.durationMinutes || lesson.exam?.durationMinutes) || 10,
                passPercent: Number(firstTest?.passPercent || lesson.exam?.passPercent) || 80,
              },
            });

            // Chỉ reset cấu trúc câu hỏi/nhóm/đề thi của bài học, KHÔNG xóa EnglishLessonProgress / EnglishExamAttempt
            await tx.englishQuestion.deleteMany({ where: { lessonId } });
            await tx.englishExamGroup.deleteMany({ where: { lessonId } });
            await tx.englishExamTest.deleteMany({ where: { lessonId } });

            // A) Practice groups & questions
            const pGroups = Array.isArray(lesson.practice?.groups) ? lesson.practice.groups : [];
            if (pGroups.length > 0) {
              await tx.englishExamGroup.createMany({
                data: pGroups.map((grp: any, gIdx: number) => ({
                  id: String(grp.id || `${lessonId}-pg${gIdx + 1}`),
                  lessonId,
                  scope: 'practice',
                  testId: null,
                  order: Number(grp.order) || gIdx + 1,
                  title: grp.title ? String(grp.title) : null,
                  instruction: String(grp.instruction || ''),
                  sourceTextLayout: grp.sourceTextLayout ? String(grp.sourceTextLayout) : null,
                  visualsJson: null,
                  audioAssetId: grp.audioId ? String(grp.audioId) : null,
                  mode: String(grp.displayMode || 'question_cards'),
                  layoutMode: String(grp.displayMode || 'question_cards'),
                })),
              });
            }

            const pQuestions = Array.isArray(lesson.practice?.questions) ? lesson.practice.questions : [];
            if (pQuestions.length > 0) {
              practiceQuestionsTotal += pQuestions.length;
              await tx.englishQuestion.createMany({
                data: pQuestions.map((q: any, qIdx: number) => ({
                  id: String(q.id || `${lessonId}-pq${qIdx + 1}`),
                  lessonId,
                  groupId: q.groupId ? String(q.groupId) : null,
                  scope: 'practice',
                  testId: null,
                  number: Number(q.number) || qIdx + 1,
                  numberInGroup: Number(q.numberInGroup || q.number) || qIdx + 1,
                  prompt: String(q.prompt || ''),
                  type: String(q.type || 'single_choice'),
                  points: typeof q.points === 'number' ? q.points : 1,
                  difficulty: q.difficulty ? String(q.difficulty) : null,
                  optionsJson: Array.isArray(q.options) ? JSON.stringify(q.options) : null,
                  correctOptionId: q.correctOptionId ? String(q.correctOptionId) : null,
                  acceptedAnswersJson: Array.isArray(q.acceptedAnswers)
                    ? JSON.stringify(q.acceptedAnswers)
                    : null,
                  optionFeedbackJson: q.optionFeedback ? JSON.stringify(q.optionFeedback) : null,
                  feedbackCorrect: q.feedbackCorrect ? String(q.feedbackCorrect) : null,
                  feedbackIncorrect: q.feedbackIncorrect ? String(q.feedbackIncorrect) : null,
                  modelAnswer: q.modelAnswer ? String(q.modelAnswer) : null,
                  rubricJson: Array.isArray(q.rubric) ? JSON.stringify(q.rubric) : null,
                  explanation: q.explanation ? String(q.explanation) : null,
                  keyStatus: q.keyStatus ? String(q.keyStatus) : null,
                  needsReview: q.keyStatus === 'needs_review' || Boolean(q.needsReview),
                  autoGradingEligible: q.autoGradingEligible !== false,
                })),
              });
            }

            // B) Exam tests (2 đề độc lập / bài) + groups + questions
            const tests = Array.isArray(lesson.exam?.tests) ? lesson.exam.tests : [];
            const questionToTestId = new Map<string, string>();
            const groupToTestId = new Map<string, string>();

            if (tests.length > 0) {
              examTestsTotal += tests.length;
              for (const t of tests) {
                for (const qid of t.questionIds || []) {
                  questionToTestId.set(String(qid), String(t.id));
                }
                for (const sec of t.sections || []) {
                  if (sec.groupId) groupToTestId.set(String(sec.groupId), String(t.id));
                }
              }

              await tx.englishExamTest.createMany({
                data: tests.map((t: any, tIdx: number) => ({
                  id: String(t.id || `${lessonId}-exam${tIdx + 1}`),
                  lessonId,
                  order: Number(t.order) || tIdx + 1,
                  title: String(t.title || `Bài kiểm tra ${tIdx + 1}`),
                  durationMinutes: Number(t.durationMinutes) || 10,
                  passPercent: Number(t.passPercent) || 80,
                  sectionsJson: Array.isArray(t.sections) ? JSON.stringify(t.sections) : null,
                  questionIdsJson: Array.isArray(t.questionIds) ? JSON.stringify(t.questionIds) : null,
                })),
              });
            }

            const eGroups = Array.isArray(lesson.exam?.groups) ? lesson.exam.groups : [];
            if (eGroups.length > 0) {
              await tx.englishExamGroup.createMany({
                data: eGroups.map((grp: any, gIdx: number) => ({
                  id: String(grp.id || `${lessonId}-eg${gIdx + 1}`),
                  lessonId,
                  scope: 'exam',
                  testId: groupToTestId.get(String(grp.id)) || null,
                  order: Number(grp.order) || gIdx + 1,
                  title: grp.title ? String(grp.title) : null,
                  instruction: String(grp.instruction || ''),
                  sourceTextLayout: grp.sourceTextLayout ? String(grp.sourceTextLayout) : null,
                  visualsJson:
                    Array.isArray(grp.visuals) && grp.visuals.length > 0
                      ? JSON.stringify(grp.visuals)
                      : null,
                  audioAssetId: grp.audioId ? String(grp.audioId) : null,
                  mode: String(grp.mode || grp.displayMode || 'single_choice'),
                  layoutMode: String(grp.layoutMode || grp.displayMode || 'native_question_cards'),
                })),
              });
            }

            const eQuestions = Array.isArray(lesson.exam?.questions) ? lesson.exam.questions : [];
            if (eQuestions.length > 0) {
              examQuestionsTotal += eQuestions.length;
              await tx.englishQuestion.createMany({
                data: eQuestions.map((q: any, qIdx: number) => ({
                  id: String(q.id || `${lessonId}-eq${qIdx + 1}`),
                  lessonId,
                  groupId: q.groupId ? String(q.groupId) : null,
                  scope: 'exam',
                  testId: questionToTestId.get(String(q.id)) || null,
                  number: Number(q.number) || qIdx + 1,
                  numberInGroup: Number(q.numberInGroup || q.number) || qIdx + 1,
                  prompt: String(q.prompt || ''),
                  type: String(q.type || 'single_choice'),
                  points: typeof q.points === 'number' ? q.points : 1,
                  difficulty: q.difficulty ? String(q.difficulty) : null,
                  optionsJson: Array.isArray(q.options) ? JSON.stringify(q.options) : null,
                  correctOptionId: q.correctOptionId ? String(q.correctOptionId) : null,
                  acceptedAnswersJson: Array.isArray(q.acceptedAnswers)
                    ? JSON.stringify(q.acceptedAnswers)
                    : null,
                  optionFeedbackJson: q.optionFeedback ? JSON.stringify(q.optionFeedback) : null,
                  feedbackCorrect: q.feedbackCorrect ? String(q.feedbackCorrect) : null,
                  feedbackIncorrect: q.feedbackIncorrect ? String(q.feedbackIncorrect) : null,
                  modelAnswer: q.modelAnswer ? String(q.modelAnswer) : null,
                  rubricJson: Array.isArray(q.rubric) ? JSON.stringify(q.rubric) : null,
                  explanation: q.explanation ? String(q.explanation) : null,
                  keyStatus: q.keyStatus ? String(q.keyStatus) : null,
                  needsReview: q.keyStatus === 'needs_review' || Boolean(q.needsReview),
                  autoGradingEligible: q.autoGradingEligible !== false,
                })),
              });
            }
          }

          if (Array.isArray(data.assessments)) {
            await tx.englishAssessment.deleteMany({});
            for (const a of data.assessments) {
              await tx.englishAssessment.create({
                data: {
                  id: String(a.id),
                  title: String(a.title || ''),
                  lessonIdsJson: JSON.stringify(a.lessonIds || []),
                  durationMinutes: Number(a.durationMinutes) || 30,
                  passPercent: Number(a.passPercent) || 80,
                  targetQuestions: Number(a.selection?.targetQuestions) || 20,
                },
              });
            }
          }
        },
        { timeout: 120000 }
      );

      return {
          modules: modulesList.length,
          lessonsCreated,
          lessonsUpdated,
          practiceQuestionsTotal,
          examTestsTotal,
          examQuestionsTotal,
          audioSaved,
          imageSaved,
          assetsSkipped,
      };
}

// ==========================================
// 1C. ADMIN: CHUNKED UPLOAD (<700KB/request -> vượt mọi giới hạn 413 của Nginx)
// ==========================================
router.post('/admin/english/import-chunk', requireAdmin, async (req: Request, res: Response) => {
  const { uploadId, index, total, chunk, mode = 'full' } = req.body || {};
  const safeId = String(uploadId || '').replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeId || typeof index !== 'number' || typeof total !== 'number' || typeof chunk !== 'string') {
    return res.status(400).json({ error: 'Thiếu thông tin mảnh upload' });
  }

  const tmpPath = path.join(os.tmpdir(), `english-import-${safeId}.json`);
  try {
    const buf = Buffer.from(chunk, 'base64');
    if (index === 0) {
      fs.writeFileSync(tmpPath, buf);
    } else {
      fs.appendFileSync(tmpPath, buf);
    }

    if (index < total - 1) {
      return res.json({ success: true, done: false, received: index + 1, total });
    }

    const rawText = fs.readFileSync(tmpPath, 'utf-8');
    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);

    const data = JSON.parse(rawText);
    if (!data || !Array.isArray(data.lessons) || data.lessons.length === 0) {
      return res.status(400).json({ error: 'File JSON không hợp lệ (thiếu danh sách lessons).' });
    }

    if (mode === 'theory') {
      const existingLessons = await prisma.englishLesson.findMany({ select: { id: true } });
      const existingIds = new Set(existingLessons.map((l) => l.id));
      let updatedCount = 0;
      let skippedCount = 0;
      await prisma.$transaction(
        async (tx) => {
          for (const lesson of data.lessons) {
            const lessonId = String(lesson.id || '');
            if (!lessonId || !existingIds.has(lessonId) || !lesson.theory) {
              skippedCount++;
              continue;
            }
            await tx.englishLesson.update({
              where: { id: lessonId },
              data: {
                theoryJson: JSON.stringify(lesson.theory),
                ...(typeof lesson.estimatedMinutes === 'number'
                  ? { estimatedMinutes: lesson.estimatedMinutes }
                  : {}),
                ...(lesson.objective ? { objective: String(lesson.objective) } : {}),
              },
            });
            updatedCount++;
          }
        },
        { timeout: 60000 }
      );
      return res.json({
        success: true,
        done: true,
        summary: { updatedLessons: updatedCount, skippedLessons: skippedCount },
      });
    }

    const summary = await runFullEnglishImport(data);
    return res.json({ success: true, done: true, summary });
  } catch (e: any) {
    if (fs.existsSync(tmpPath)) {
      try {
        fs.unlinkSync(tmpPath);
      } catch {}
    }
    console.error('Import chunk error:', e);
    return res.status(500).json({ error: e?.message || 'Lỗi xử lý file JSON khi import' });
  }
});

// ==========================================
// 1B. ADMIN: CHỈ CẬP NHẬT LÝ THUYẾT (V4.1)
// ==========================================
router.post('/admin/english/import-theory', requireAdmin, (req: Request, res: Response) => {
  uploadJsonMiddleware.single('file')(req, res, async (err: any) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'File JSON không hợp lệ' });
    }

    try {
      let data: any = null;
      if (req.file?.buffer) {
        data = JSON.parse(req.file.buffer.toString('utf-8'));
      } else if (req.body?.useServerFile) {
        const candidates = [
          path.resolve(__dirname, '../../../lay-goc-tieng-anh-khoahocfree-v4.1-theory.json'),
          path.resolve(__dirname, '../../lay-goc-tieng-anh-khoahocfree-v4.1-theory.json'),
          path.resolve(process.cwd(), 'lay-goc-tieng-anh-khoahocfree-v4.1-theory.json'),
          path.resolve(process.cwd(), '../lay-goc-tieng-anh-khoahocfree-v4.1-theory.json'),
          'D:/lay-goc-tieng-anh-khoahocfree-v4.1-theory.json',
        ];
        const foundPath = candidates.find((p) => fs.existsSync(p));
        if (!foundPath) {
          return res.status(404).json({
            error: 'Không tìm thấy file lay-goc-tieng-anh-khoahocfree-v4.1-theory.json trên server.',
          });
        }
        data = JSON.parse(fs.readFileSync(foundPath, 'utf-8'));
      } else {
        return res.status(400).json({ error: 'Vui lòng chọn file JSON V4.1 để cập nhật lý thuyết' });
      }

      if (!data || !Array.isArray(data.lessons) || data.lessons.length === 0) {
        return res.status(400).json({ error: 'File JSON không có danh sách lessons hợp lệ.' });
      }

      const existingLessons = await prisma.englishLesson.findMany({ select: { id: true } });
      const existingIds = new Set(existingLessons.map((l) => l.id));

      let updatedCount = 0;
      let skippedCount = 0;

      await prisma.$transaction(
        async (tx) => {
          for (const lesson of data.lessons) {
            const lessonId = String(lesson.id || '');
            if (!lessonId || !existingIds.has(lessonId) || !lesson.theory) {
              skippedCount++;
              continue;
            }
            await tx.englishLesson.update({
              where: { id: lessonId },
              data: {
                theoryJson: JSON.stringify(lesson.theory),
                ...(typeof lesson.estimatedMinutes === 'number'
                  ? { estimatedMinutes: lesson.estimatedMinutes }
                  : {}),
                ...(lesson.objective ? { objective: String(lesson.objective) } : {}),
              },
            });
            updatedCount++;
          }
        },
        { timeout: 60000 }
      );

      return res.json({
        success: true,
        summary: {
          updatedLessons: updatedCount,
          skippedLessons: skippedCount,
        },
      });
    } catch (e: any) {
      console.error('Import English theory V4.1 error:', e);
      return res.status(500).json({ error: e?.message || 'Lỗi khi cập nhật lý thuyết V4.1' });
    }
  });
});

// ==========================================
// 2. LEARNER: ROADMAP & LESSON DETAIL
// ==========================================
router.get('/english/roadmap', async (req: AuthedRequest, res: Response) => {
  try {
    const userId = req.authUser?.id;
    const isAdmin = req.authUser?.role === 'admin';

    const [modules, progressList, assessments] = await Promise.all([
      prisma.englishModule.findMany({
        orderBy: { order: 'asc' },
        include: {
          lessons: {
            where: isAdmin ? {} : { isPublished: true },
            orderBy: { order: 'asc' },
            select: {
              id: true,
              moduleId: true,
              order: true,
              title: true,
              objective: true,
              estimatedMinutes: true,
              isPublished: true,
              durationMinutes: true,
              passPercent: true,
              _count: {
                select: {
                  tests: true,
                  questions: true,
                },
              },
            },
          },
        },
      }),
      userId
        ? prisma.englishLessonProgress.findMany({
            where: { userId },
            orderBy: { updatedAt: 'desc' },
          })
        : Promise.resolve([]),
      prisma.englishAssessment.findMany(),
    ]);

    const progressMap = new Map(progressList.map((p) => [p.lessonId, p]));
    const lastLessonId = progressList.length > 0 ? progressList[0].lessonId : null;

    let totalLessons = 0;
    let completedLessons = 0;
    let inProgressLessons = 0;

    const formattedModules = modules.map((m) => ({
      id: m.id,
      title: m.title,
      order: m.order,
      lessons: m.lessons.map((l) => {
        totalLessons++;
        const prog = progressMap.get(l.id) || null;
        const isCompleted = Boolean(prog && (prog.examPassed || (prog.theoryDone && prog.practiceDone)));
        const isInProgress = Boolean(
          !isCompleted &&
            prog &&
            (prog.theoryDone || prog.practiceDone || prog.examScore !== null || prog.lastAnswersJson)
        );
        if (isCompleted) completedLessons++;
        else if (isInProgress) inProgressLessons++;

        const status: 'not_started' | 'in_progress' | 'completed' = isCompleted
          ? 'completed'
          : isInProgress
          ? 'in_progress'
          : 'not_started';

        return {
          id: l.id,
          moduleId: l.moduleId,
          order: l.order,
          title: l.title,
          objective: l.objective,
          estimatedMinutes: l.estimatedMinutes,
          isPublished: l.isPublished,
          durationMinutes: l.durationMinutes,
          passPercent: l.passPercent,
          testsCount: l._count.tests,
          questionsCount: l._count.questions,
          status,
          progress: prog
            ? {
                theoryDone: prog.theoryDone,
                practiceDone: prog.practiceDone,
                examScore: prog.examScore,
                bestExamScore: prog.bestExamScore ?? prog.examScore,
                examPassed: prog.examPassed,
              }
            : null,
        };
      }),
    }));

    return res.json({
      modules: formattedModules,
      assessments: assessments.map((a) => ({
        ...a,
        lessonIds: safeJsonParse<string[]>(a.lessonIdsJson, []),
      })),
      lastLessonId,
      stats: {
        totalModules: formattedModules.length,
        totalLessons,
        completedLessons,
        inProgressLessons,
      },
    });
  } catch (err) {
    console.error('English roadmap error:', err);
    return res.status(500).json({ error: 'Không thể tải lộ trình Lấy gốc tiếng Anh' });
  }
});

router.get('/english/lessons/:id', async (req: AuthedRequest, res: Response) => {
  try {
    const lessonId = String(req.params.id);
    const userId = req.authUser?.id;

    const [lesson, allOrderedLessons, progress, attempts] = await Promise.all([
      prisma.englishLesson.findUnique({
        where: { id: lessonId },
        include: {
          module: true,
          tests: { orderBy: { order: 'asc' } },
          groups: { orderBy: { order: 'asc' } },
          questions: { orderBy: { number: 'asc' } },
        },
      }),
      prisma.englishLesson.findMany({
        where: { isPublished: true },
        orderBy: { order: 'asc' },
        select: { id: true, title: true, order: true },
      }),
      userId
        ? prisma.englishLessonProgress.findUnique({
            where: { userId_lessonId: { userId, lessonId } },
          })
        : Promise.resolve(null),
      userId
        ? prisma.englishExamAttempt.findMany({
            where: { userId, lessonId },
            orderBy: { createdAt: 'desc' },
            take: 20,
          })
        : Promise.resolve([]),
    ]);

    if (!lesson) {
      return res.status(404).json({ error: 'Không tìm thấy bài học' });
    }

    // Chỉ lấy metadata đường dẫn của các audio/asset được dùng trong bài học này (KHÔNG gửi transcript trước khi nộp/kiểm tra)
    const referencedAssetIds = Array.from(
      new Set(lesson.groups.map((g) => g.audioAssetId).filter(Boolean) as string[])
    );
    const lessonAssets =
      referencedAssetIds.length > 0
        ? await prisma.englishAsset.findMany({
            where: { id: { in: referencedAssetIds } },
            select: { id: true, relativeUrl: true, durationSeconds: true },
          })
        : [];
    const assetMap = new Map(lessonAssets.map((a) => [a.id, a]));

    const theory = safeJsonParse<any>(lesson.theoryJson, { sections: [] });
    const practiceMeta = safeJsonParse<any>(lesson.practiceJson, {});

    const formatGroup = (g: any) => {
      const asset = g.audioAssetId ? assetMap.get(g.audioAssetId) : null;
      return {
        id: g.id,
        testId: g.testId,
        order: g.order,
        title: g.title,
        instruction: g.instruction,
        sourceTextLayout: g.sourceTextLayout,
        audioAssetId: g.audioAssetId,
        audioUrl: asset?.relativeUrl || null,
        audioDuration: asset?.durationSeconds || null,
        mode: g.mode,
        layoutMode: g.layoutMode,
      };
    };

    // KHÔNG TRẢ ĐÁP ÁN, GIẢI THÍCH, OPTION FEEDBACK, MODEL ANSWER, HAY TRANSCRIPT TRƯỚC KHI CHECK/NỘP BÀI
    const sanitizeQuestion = (q: any) => ({
      id: q.id,
      groupId: q.groupId,
      testId: q.testId,
      number: q.number,
      numberInGroup: q.numberInGroup,
      prompt: q.prompt,
      type: q.type,
      points: q.points,
      difficulty: q.difficulty,
      options: safeJsonParse<any[] | null>(q.optionsJson, null),
      rubric: safeJsonParse<any[] | null>(q.rubricJson, null),
      autoGradingEligible: q.autoGradingEligible,
    });

    const practiceGroups = lesson.groups.filter((g) => g.scope === 'practice').map(formatGroup);
    const practiceQuestions = lesson.questions
      .filter((q) => q.scope === 'practice')
      .map(sanitizeQuestion);

    const examGroups = lesson.groups.filter((g) => g.scope === 'exam').map(formatGroup);
    const examQuestions = lesson.questions.filter((q) => q.scope === 'exam').map(sanitizeQuestion);

    const tests = lesson.tests.map((t) => ({
      id: t.id,
      order: t.order,
      title: t.title,
      durationMinutes: t.durationMinutes,
      passPercent: t.passPercent,
      questionIds: safeJsonParse<string[]>(t.questionIdsJson, []),
      sections: safeJsonParse<any[]>(t.sectionsJson, []),
    }));

    // Nếu user đã đăng nhập, đánh dấu đã mở bài học (trạng thái Đang học)
    if (userId) {
      prisma.englishLessonProgress
        .upsert({
          where: { userId_lessonId: { userId, lessonId } },
          update: { lastOpenedAt: new Date() },
          create: { userId, lessonId, lastOpenedAt: new Date() },
        })
        .catch(() => {});
    }

    const idx = allOrderedLessons.findIndex((x) => x.id === lessonId);
    const prevLesson = idx > 0 ? allOrderedLessons[idx - 1] : null;
    const nextLesson = idx >= 0 && idx < allOrderedLessons.length - 1 ? allOrderedLessons[idx + 1] : null;

    return res.json({
      id: lesson.id,
      moduleId: lesson.moduleId,
      moduleTitle: lesson.module.title,
      order: lesson.order,
      title: lesson.title,
      objective: lesson.objective,
      estimatedMinutes: lesson.estimatedMinutes,
      theory,
      practice: {
        title: practiceMeta.title || 'Bài tập thực hành',
        groups: practiceGroups,
        questions: practiceQuestions,
        sourceActivities: practiceMeta.sourceActivities || [],
      },
      exam: {
        title: lesson.examTitle || 'Thi online cuối bài',
        durationMinutes: lesson.durationMinutes,
        passPercent: lesson.passPercent,
        tests,
        groups: examGroups,
        questions: examQuestions,
      },
      prevLesson,
      nextLesson,
      progress: progress
        ? {
            theoryDone: progress.theoryDone,
            practiceDone: progress.practiceDone,
            examScore: progress.examScore,
            bestExamScore: progress.bestExamScore ?? progress.examScore,
            examPassed: progress.examPassed,
            lastAnswers: safeJsonParse<Record<string, string>>(progress.lastAnswersJson, {}),
          }
        : null,
      attempts: attempts.map((a) => ({
        id: a.id,
        testId: a.testId,
        testTitle: a.testTitle,
        scorePercent: a.scorePercent,
        earnedPoints: a.earnedPoints,
        maxPoints: a.maxPoints,
        passed: a.passed,
        createdAt: a.createdAt,
      })),
    });
  } catch (err) {
    console.error('Get English lesson error:', err);
    return res.status(500).json({ error: 'Không thể tải nội dung bài học' });
  }
});

// Tab 2 - Bài tập: Kiểm tra từng câu -> trả đáp án đúng/sai, giải thích từng phương án & transcript audio
router.post('/english/lessons/:id/practice-check', async (req: Request, res: Response) => {
  try {
    const lessonId = String(req.params.id);
    const { questionId, answer } = req.body || {};
    if (!questionId) {
      return res.status(400).json({ error: 'Thiếu questionId' });
    }

    const q = await prisma.englishQuestion.findFirst({
      where: { id: String(questionId), lessonId },
      include: { group: true },
    });
    if (!q) {
      return res.status(404).json({ error: 'Không tìm thấy câu hỏi' });
    }

    const userAns = String(answer || '');
    const acceptedAnswers = safeJsonParse<string[]>(q.acceptedAnswersJson, []);
    const optionFeedback = safeJsonParse<Record<string, string>>(q.optionFeedbackJson, {});
    const rubric = safeJsonParse<any[]>(q.rubricJson, []);

    let isCorrect = false;
    if (q.type === 'self_review') {
      isCorrect = true;
    } else if (q.type === 'single_choice') {
      isCorrect = Boolean(q.correctOptionId && userAns.trim() === q.correctOptionId);
    } else {
      const normUser = normalizeFillBlank(userAns);
      isCorrect = Boolean(
        normUser && acceptedAnswers.some((acc) => normalizeFillBlank(acc) === normUser)
      );
    }

    let transcript: string | null = null;
    if (q.group?.audioAssetId) {
      const asset = await prisma.englishAsset.findUnique({
        where: { id: q.group.audioAssetId },
        select: { transcript: true },
      });
      transcript = asset?.transcript || null;
    }

    return res.json({
      questionId: q.id,
      type: q.type,
      isCorrect,
      correctOptionId: q.correctOptionId,
      acceptedAnswers,
      explanation: q.explanation,
      optionFeedback,
      selectedFeedback: userAns && optionFeedback[userAns] ? optionFeedback[userAns] : null,
      feedbackCorrect: q.feedbackCorrect,
      feedbackIncorrect: q.feedbackIncorrect,
      modelAnswer: q.modelAnswer,
      rubric,
      transcript,
    });
  } catch {
    return res.status(500).json({ error: 'Không thể kiểm tra đáp án' });
  }
});

// Tab 3 - Thi online: Nộp 1 trong 2 đề độc lập -> chấm điểm backend, trả đáp án/lời giải/transcript & lưu lịch sử + điểm cao nhất
router.post('/english/lessons/:id/submit-exam', async (req: AuthedRequest, res: Response) => {
  try {
    const lessonId = String(req.params.id);
    const userId = req.authUser?.id;
    const testId = req.body?.testId ? String(req.body.testId) : null;
    const answers: Record<string, string> = req.body?.answers || {};

    const lesson = await prisma.englishLesson.findUnique({
      where: { id: lessonId },
      include: {
        tests: { orderBy: { order: 'asc' } },
        groups: { where: { scope: 'exam' } },
        questions: { where: { scope: 'exam' }, orderBy: { number: 'asc' } },
      },
    });
    if (!lesson) {
      return res.status(404).json({ error: 'Không tìm thấy bài học' });
    }

    const activeTest =
      (testId ? lesson.tests.find((t) => t.id === testId) : lesson.tests[0]) || null;
    const testQuestionIds = activeTest
      ? new Set(safeJsonParse<string[]>(activeTest.questionIdsJson, []))
      : null;

    const targetQuestions = testQuestionIds
      ? lesson.questions.filter((q) => testQuestionIds.has(q.id))
      : lesson.questions;

    let maxPoints = 0;
    let earnedPoints = 0;
    const results: Record<string, any> = {};
    const audioAssetIds = new Set<string>();

    const groupMap = new Map(lesson.groups.map((g) => [g.id, g]));

    for (const q of targetQuestions) {
      if (q.groupId) {
        const g = groupMap.get(q.groupId);
        if (g?.audioAssetId) audioAssetIds.add(g.audioAssetId);
      }

      const pts = q.points || 1;
      const userAns = String(answers[q.id] || '');
      const acceptedAnswers = safeJsonParse<string[]>(q.acceptedAnswersJson, []);
      const optionFeedback = safeJsonParse<Record<string, string>>(q.optionFeedbackJson, {});
      let isCorrect = false;

      if (q.type === 'single_choice') {
        isCorrect = Boolean(q.correctOptionId && userAns.trim() === q.correctOptionId);
      } else {
        const normUser = normalizeFillBlank(userAns);
        isCorrect = Boolean(
          normUser && acceptedAnswers.some((acc) => normalizeFillBlank(acc) === normUser)
        );
      }

      if (q.autoGradingEligible !== false) {
        maxPoints += pts;
        if (isCorrect) earnedPoints += pts;
      }

      results[q.id] = {
        isCorrect,
        userAnswer: userAns,
        correctOptionId: q.correctOptionId,
        acceptedAnswers,
        explanation: q.explanation,
        optionFeedback,
        feedbackCorrect: q.feedbackCorrect,
        feedbackIncorrect: q.feedbackIncorrect,
      };
    }

    const passPercent = activeTest?.passPercent || lesson.passPercent || 80;
    const scorePercent =
      maxPoints > 0 ? Math.round((100 * earnedPoints / maxPoints) * 100) / 100 : 0;
    const passed = scorePercent >= passPercent;

    // Lấy transcript cho audio thuộc đề thi vừa nộp
    const transcripts: Record<string, string> = {};
    if (audioAssetIds.size > 0) {
      const assets = await prisma.englishAsset.findMany({
        where: { id: { in: Array.from(audioAssetIds) } },
        select: { id: true, transcript: true },
      });
      for (const a of assets) {
        if (a.transcript) transcripts[a.id] = a.transcript;
      }
    }

    let bestExamScore = scorePercent;

    if (userId) {
      const existingProg = await prisma.englishLessonProgress.findUnique({
        where: { userId_lessonId: { userId, lessonId } },
      });
      const prevBest = existingProg?.bestExamScore ?? existingProg?.examScore ?? 0;
      bestExamScore = Math.max(prevBest, scorePercent);

      await Promise.all([
        prisma.englishExamAttempt.create({
          data: {
            userId,
            lessonId,
            testId: activeTest?.id || `${lessonId}-exam`,
            testTitle: activeTest?.title || lesson.examTitle || 'Thi online',
            scorePercent,
            earnedPoints,
            maxPoints,
            passed,
            answersJson: JSON.stringify(answers),
          },
        }),
        prisma.englishLessonProgress.upsert({
          where: { userId_lessonId: { userId, lessonId } },
          update: {
            examScore: scorePercent,
            bestExamScore,
            examMaxScore: 100,
            examPassed: Boolean(existingProg?.examPassed || passed),
            lastAnswersJson: JSON.stringify(answers),
            lastOpenedAt: new Date(),
          },
          create: {
            userId,
            lessonId,
            examScore: scorePercent,
            bestExamScore,
            examMaxScore: 100,
            examPassed: passed,
            lastAnswersJson: JSON.stringify(answers),
            lastOpenedAt: new Date(),
          },
        }),
      ]);
    }

    return res.json({
      testId: activeTest?.id || null,
      testTitle: activeTest?.title || lesson.examTitle,
      scorePercent,
      bestExamScore,
      earnedPoints,
      maxPoints,
      passed,
      passPercent,
      results,
      transcripts,
      savedToProfile: Boolean(userId),
    });
  } catch (err) {
    console.error('Submit English exam error:', err);
    return res.status(500).json({ error: 'Không thể chấm bài thi' });
  }
});

// Lưu tiến độ Lý thuyết / Bài tập / Tự động lưu nháp bài thi
router.post('/english/lessons/:id/progress', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const lessonId = String(req.params.id);
    const userId = req.authUser!.id;
    const { theoryDone, practiceDone, lastAnswers } = req.body || {};

    const updateData: any = { lastOpenedAt: new Date() };
    if (typeof theoryDone === 'boolean') updateData.theoryDone = theoryDone;
    if (typeof practiceDone === 'boolean') updateData.practiceDone = practiceDone;
    if (lastAnswers && typeof lastAnswers === 'object') {
      updateData.lastAnswersJson = JSON.stringify(lastAnswers);
    }

    const progress = await prisma.englishLessonProgress.upsert({
      where: { userId_lessonId: { userId, lessonId } },
      update: updateData,
      create: {
        userId,
        lessonId,
        theoryDone: Boolean(theoryDone),
        practiceDone: Boolean(practiceDone),
        lastAnswersJson: lastAnswers ? JSON.stringify(lastAnswers) : null,
        lastOpenedAt: new Date(),
      },
    });

    return res.json(progress);
  } catch {
    return res.status(500).json({ error: 'Không thể lưu tiến độ học tập' });
  }
});

// ==========================================
// 3. ADMIN: QUẢN LÝ & THỐNG KÊ
// ==========================================
router.get('/admin/english/stats', requireAdmin, async (_req: Request, res: Response) => {
  try {
    const [
      totalLessons,
      publishedLessons,
      practiceCount,
      examTestsCount,
      audioCount,
      totalAttempts,
      passedAttempts,
      progressRows,
      recentAttempts,
    ] = await Promise.all([
      prisma.englishLesson.count(),
      prisma.englishLesson.count({ where: { isPublished: true } }),
      prisma.englishQuestion.count({ where: { scope: 'practice' } }),
      prisma.englishExamTest.count(),
      prisma.englishAsset.count({ where: { mimeType: { startsWith: 'audio/' } } }),
      prisma.englishExamAttempt.count(),
      prisma.englishExamAttempt.count({ where: { passed: true } }),
      prisma.englishLessonProgress.findMany({
        select: { userId: true, theoryDone: true, practiceDone: true, examPassed: true },
      }),
      prisma.englishExamAttempt.findMany({
        orderBy: { createdAt: 'desc' },
        take: 15,
        include: {
          user: { select: { email: true, name: true } },
          lesson: { select: { title: true, order: true } },
        },
      }),
    ]);

    const activeLearners = new Set(progressRows.map((p) => p.userId)).size;
    const completedEntries = progressRows.filter(
      (p) => p.examPassed || (p.theoryDone && p.practiceDone)
    ).length;

    return res.json({
      totalLessons,
      publishedLessons,
      practiceCount,
      examTestsCount,
      audioCount,
      activeLearners,
      completedEntries,
      totalAttempts,
      passedAttempts,
      recentAttempts,
    });
  } catch (err) {
    console.error('Admin English stats error:', err);
    return res.status(500).json({ error: 'Không thể tải thống kê Lấy gốc tiếng Anh' });
  }
});

router.get('/admin/english/lessons/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const lesson = await prisma.englishLesson.findUnique({
      where: { id: String(req.params.id) },
      include: {
        module: true,
        tests: { orderBy: { order: 'asc' } },
        groups: { orderBy: { order: 'asc' } },
        questions: { orderBy: { number: 'asc' } },
      },
    });
    if (!lesson) return res.status(404).json({ error: 'Không tìm thấy bài học' });

    const assetIds = Array.from(
      new Set(lesson.groups.map((g) => g.audioAssetId).filter(Boolean) as string[])
    );
    const assets =
      assetIds.length > 0
        ? await prisma.englishAsset.findMany({ where: { id: { in: assetIds } } })
        : [];

    return res.json({
      ...lesson,
      theory: safeJsonParse(lesson.theoryJson, { sections: [] }),
      practice: safeJsonParse(lesson.practiceJson, {}),
      assets,
      questions: lesson.questions.map((q) => ({
        ...q,
        options: safeJsonParse(q.optionsJson, []),
        acceptedAnswers: safeJsonParse(q.acceptedAnswersJson, []),
        optionFeedback: safeJsonParse(q.optionFeedbackJson, {}),
        rubric: safeJsonParse(q.rubricJson, []),
      })),
    });
  } catch {
    return res.status(500).json({ error: 'Không thể tải dữ liệu bài học' });
  }
});

router.post('/admin/english/lessons', requireAdmin, async (req: Request, res: Response) => {
  try {
    const { moduleId, title, objective, order, estimatedMinutes, durationMinutes, passPercent, isPublished } =
      req.body || {};
    if (!moduleId || !title) {
      return res.status(400).json({ error: 'Chương và tên bài học là bắt buộc' });
    }
    const id = `u_${Date.now()}`;
    const created = await prisma.englishLesson.create({
      data: {
        id,
        moduleId: String(moduleId),
        title: String(title).trim(),
        objective: objective ? String(objective) : null,
        order: Number(order) || 99,
        estimatedMinutes: Number(estimatedMinutes) || 15,
        durationMinutes: Number(durationMinutes) || 10,
        passPercent: Number(passPercent) || 80,
        isPublished: isPublished !== false,
        theoryJson: JSON.stringify({ format: 'native_sections_v1', sections: [] }),
        practiceJson: JSON.stringify({ title: 'Bài tập thực hành', mode: 'interactive' }),
      },
    });
    return res.status(201).json(created);
  } catch {
    return res.status(500).json({ error: 'Không thể tạo bài học mới' });
  }
});

router.put('/admin/english/lessons/reorder', requireAdmin, async (req: Request, res: Response) => {
  try {
    const items: Array<{ id: string; order: number; moduleId?: string }> = req.body?.items || [];
    await prisma.$transaction(
      items.map((it) =>
        prisma.englishLesson.update({
          where: { id: String(it.id) },
          data: {
            order: Number(it.order),
            ...(it.moduleId ? { moduleId: String(it.moduleId) } : {}),
          },
        })
      )
    );
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: 'Không thể sắp xếp bài học' });
  }
});

router.put('/admin/english/lessons/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const b = req.body || {};
    const data: any = {};
    if (typeof b.title === 'string') data.title = b.title.trim();
    if (typeof b.objective === 'string') data.objective = b.objective;
    if (typeof b.moduleId === 'string') data.moduleId = b.moduleId;
    if (typeof b.order === 'number') data.order = b.order;
    if (typeof b.estimatedMinutes === 'number') data.estimatedMinutes = b.estimatedMinutes;
    if (typeof b.durationMinutes === 'number') data.durationMinutes = b.durationMinutes;
    if (typeof b.passPercent === 'number') data.passPercent = b.passPercent;
    if (typeof b.isPublished === 'boolean') data.isPublished = b.isPublished;
    if (b.theory !== undefined) {
      data.theoryJson = typeof b.theory === 'string' ? b.theory : JSON.stringify(b.theory);
    }
    if (b.practice !== undefined) {
      data.practiceJson = typeof b.practice === 'string' ? b.practice : JSON.stringify(b.practice);
    }

    const updated = await prisma.englishLesson.update({
      where: { id: String(req.params.id) },
      data,
    });
    return res.json(updated);
  } catch {
    return res.status(500).json({ error: 'Không thể cập nhật bài học' });
  }
});

router.delete('/admin/english/lessons/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    await prisma.englishLesson.delete({ where: { id: String(req.params.id) } });
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: 'Không thể xóa bài học' });
  }
});

router.post('/admin/english/questions', requireAdmin, async (req: Request, res: Response) => {
  try {
    const b = req.body || {};
    if (!b.lessonId || !b.prompt) {
      return res.status(400).json({ error: 'Thiếu lessonId hoặc nội dung câu hỏi' });
    }
    const created = await prisma.englishQuestion.create({
      data: {
        id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        lessonId: String(b.lessonId),
        groupId: b.groupId ? String(b.groupId) : null,
        scope: b.scope === 'practice' ? 'practice' : 'exam',
        testId: b.testId ? String(b.testId) : null,
        number: Number(b.number) || 1,
        numberInGroup: Number(b.numberInGroup) || 1,
        prompt: String(b.prompt),
        type: String(b.type || 'single_choice'),
        points: Number(b.points) || 1,
        optionsJson: Array.isArray(b.options) ? JSON.stringify(b.options) : null,
        correctOptionId: b.correctOptionId ? String(b.correctOptionId) : null,
        acceptedAnswersJson: Array.isArray(b.acceptedAnswers)
          ? JSON.stringify(b.acceptedAnswers)
          : null,
        explanation: b.explanation ? String(b.explanation) : null,
        needsReview: Boolean(b.needsReview),
        autoGradingEligible: b.autoGradingEligible !== false,
      },
    });
    return res.status(201).json(created);
  } catch {
    return res.status(500).json({ error: 'Không thể thêm câu hỏi' });
  }
});

router.put('/admin/english/questions/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    const b = req.body || {};
    const data: any = {};
    if (typeof b.prompt === 'string') data.prompt = b.prompt;
    if (typeof b.type === 'string') data.type = b.type;
    if (typeof b.scope === 'string') data.scope = b.scope;
    if (typeof b.number === 'number') data.number = b.number;
    if (typeof b.points === 'number') data.points = b.points;
    if (Array.isArray(b.options)) data.optionsJson = JSON.stringify(b.options);
    if (b.correctOptionId !== undefined) data.correctOptionId = b.correctOptionId || null;
    if (Array.isArray(b.acceptedAnswers)) {
      data.acceptedAnswersJson = JSON.stringify(b.acceptedAnswers);
    }
    if (b.explanation !== undefined) data.explanation = b.explanation || null;
    if (typeof b.needsReview === 'boolean') data.needsReview = b.needsReview;
    if (typeof b.autoGradingEligible === 'boolean') data.autoGradingEligible = b.autoGradingEligible;

    const updated = await prisma.englishQuestion.update({
      where: { id: String(req.params.id) },
      data,
    });
    return res.json(updated);
  } catch {
    return res.status(500).json({ error: 'Không thể cập nhật câu hỏi' });
  }
});

router.delete('/admin/english/questions/:id', requireAdmin, async (req: Request, res: Response) => {
  try {
    await prisma.englishQuestion.delete({ where: { id: String(req.params.id) } });
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: 'Không thể xóa câu hỏi' });
  }
});

export default router;
