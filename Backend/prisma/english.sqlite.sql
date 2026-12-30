-- Add the foundation module without rebuilding any existing tables.
BEGIN IMMEDIATE;

CREATE TABLE IF NOT EXISTS "EnglishAsset" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "relativeUrl" TEXT NOT NULL,
    "originalFilename" TEXT,
    "origin" TEXT,
    "durationSeconds" REAL,
    "voice" TEXT,
    "transcript" TEXT,
    "transcriptVisibility" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

CREATE TABLE IF NOT EXISTS "EnglishModule" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "order" INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS "EnglishLesson" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "moduleId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "objective" TEXT,
    "estimatedMinutes" INTEGER NOT NULL DEFAULT 15,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "theoryJson" TEXT NOT NULL,
    "practiceJson" TEXT NOT NULL,
    "examTitle" TEXT,
    "durationMinutes" INTEGER NOT NULL DEFAULT 20,
    "passPercent" INTEGER NOT NULL DEFAULT 80,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "EnglishLesson_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "EnglishModule" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "EnglishExamTest" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lessonId" TEXT NOT NULL,
    "order" INTEGER NOT NULL,
    "title" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 10,
    "passPercent" INTEGER NOT NULL DEFAULT 80,
    "sectionsJson" TEXT,
    "questionIdsJson" TEXT,
    CONSTRAINT "EnglishExamTest_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "EnglishLesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "EnglishExamGroup" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lessonId" TEXT NOT NULL,
    "scope" TEXT NOT NULL DEFAULT 'exam',
    "testId" TEXT,
    "order" INTEGER NOT NULL,
    "title" TEXT,
    "instruction" TEXT NOT NULL,
    "sourceTextLayout" TEXT,
    "visualsJson" TEXT,
    "audioAssetId" TEXT,
    "mode" TEXT NOT NULL,
    "layoutMode" TEXT NOT NULL DEFAULT 'native_question_cards',
    CONSTRAINT "EnglishExamGroup_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "EnglishLesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "EnglishQuestion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "lessonId" TEXT NOT NULL,
    "groupId" TEXT,
    "scope" TEXT NOT NULL DEFAULT 'exam',
    "testId" TEXT,
    "number" INTEGER NOT NULL,
    "numberInGroup" INTEGER NOT NULL DEFAULT 1,
    "prompt" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "points" INTEGER NOT NULL DEFAULT 1,
    "difficulty" TEXT,
    "optionsJson" TEXT,
    "correctOptionId" TEXT,
    "acceptedAnswersJson" TEXT,
    "optionFeedbackJson" TEXT,
    "feedbackCorrect" TEXT,
    "feedbackIncorrect" TEXT,
    "modelAnswer" TEXT,
    "rubricJson" TEXT,
    "explanation" TEXT,
    "keyStatus" TEXT,
    "needsReview" BOOLEAN NOT NULL DEFAULT false,
    "autoGradingEligible" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "EnglishQuestion_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "EnglishLesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EnglishQuestion_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "EnglishExamGroup" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "EnglishAssessment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "lessonIdsJson" TEXT NOT NULL,
    "durationMinutes" INTEGER NOT NULL DEFAULT 30,
    "passPercent" INTEGER NOT NULL DEFAULT 80,
    "targetQuestions" INTEGER NOT NULL DEFAULT 20
);

CREATE TABLE IF NOT EXISTS "EnglishLessonProgress" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "theoryDone" BOOLEAN NOT NULL DEFAULT false,
    "practiceDone" BOOLEAN NOT NULL DEFAULT false,
    "examScore" REAL,
    "bestExamScore" REAL,
    "examMaxScore" REAL NOT NULL DEFAULT 100,
    "examPassed" BOOLEAN NOT NULL DEFAULT false,
    "lastAnswersJson" TEXT,
    "lastOpenedAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "EnglishLessonProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EnglishLessonProgress_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "EnglishLesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "EnglishExamAttempt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "testId" TEXT NOT NULL,
    "testTitle" TEXT NOT NULL,
    "scorePercent" REAL NOT NULL,
    "earnedPoints" REAL NOT NULL,
    "maxPoints" REAL NOT NULL,
    "passed" BOOLEAN NOT NULL,
    "answersJson" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "EnglishExamAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "EnglishExamAttempt_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "EnglishLesson" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "EnglishModule_order_idx" ON "EnglishModule"("order");

CREATE INDEX IF NOT EXISTS "EnglishLesson_moduleId_order_idx" ON "EnglishLesson"("moduleId", "order");

CREATE INDEX IF NOT EXISTS "EnglishLesson_order_idx" ON "EnglishLesson"("order");

CREATE INDEX IF NOT EXISTS "EnglishExamTest_lessonId_order_idx" ON "EnglishExamTest"("lessonId", "order");

CREATE INDEX IF NOT EXISTS "EnglishExamGroup_lessonId_scope_order_idx" ON "EnglishExamGroup"("lessonId", "scope", "order");

CREATE INDEX IF NOT EXISTS "EnglishQuestion_lessonId_scope_number_idx" ON "EnglishQuestion"("lessonId", "scope", "number");

CREATE INDEX IF NOT EXISTS "EnglishQuestion_groupId_numberInGroup_idx" ON "EnglishQuestion"("groupId", "numberInGroup");

CREATE INDEX IF NOT EXISTS "EnglishQuestion_testId_idx" ON "EnglishQuestion"("testId");

CREATE INDEX IF NOT EXISTS "EnglishLessonProgress_userId_idx" ON "EnglishLessonProgress"("userId");

CREATE UNIQUE INDEX IF NOT EXISTS "EnglishLessonProgress_userId_lessonId_key" ON "EnglishLessonProgress"("userId", "lessonId");

CREATE INDEX IF NOT EXISTS "EnglishExamAttempt_userId_lessonId_idx" ON "EnglishExamAttempt"("userId", "lessonId");

CREATE INDEX IF NOT EXISTS "EnglishExamAttempt_lessonId_testId_idx" ON "EnglishExamAttempt"("lessonId", "testId");

COMMIT;
