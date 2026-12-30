-- Add only the grammar tables and indexes to an existing CourseFree SQLite database.
BEGIN IMMEDIATE;

CREATE TABLE IF NOT EXISTS "GrammarTopic" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "hash" TEXT
);

CREATE TABLE IF NOT EXISTS "GrammarLesson" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "topicId" TEXT NOT NULL,
    "theoryJson" TEXT NOT NULL,
    "minutes" INTEGER NOT NULL,
    "hash" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "deleted" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "GrammarLesson_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "GrammarTopic" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "GrammarSource" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "metadataJson" TEXT NOT NULL,
    "hash" TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS "GrammarRevision" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "bodyJson" TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS "GrammarQuestion" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "topicId" TEXT NOT NULL,
    "lessonId" TEXT,
    "revisionId" TEXT NOT NULL,
    "source" BOOLEAN NOT NULL,
    "ocr" BOOLEAN NOT NULL,
    "duplicate" BOOLEAN NOT NULL,
    "missing" BOOLEAN NOT NULL,
    "approved" BOOLEAN NOT NULL DEFAULT false,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "hash" TEXT,
    CONSTRAINT "GrammarQuestion_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "GrammarTopic" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "GrammarQuestion_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "GrammarLesson" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "GrammarQuestion_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "GrammarRevision" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "GrammarSet" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "topicId" TEXT NOT NULL,
    "lessonId" TEXT,
    "title" TEXT NOT NULL,
    "exam" BOOLEAN NOT NULL,
    "seconds" INTEGER,
    "source" BOOLEAN NOT NULL,
    "metadataJson" TEXT,
    "hash" TEXT,
    "published" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "GrammarSet_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "GrammarTopic" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "GrammarSet_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "GrammarLesson" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "GrammarItem" (
    "setId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "points" REAL NOT NULL,

    PRIMARY KEY ("setId", "questionId"),
    CONSTRAINT "GrammarItem_setId_fkey" FOREIGN KEY ("setId") REFERENCES "GrammarSet" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "GrammarItem_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "GrammarQuestion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "GrammarProgress" (
    "userId" TEXT NOT NULL,
    "lessonId" TEXT NOT NULL,
    "theory" BOOLEAN NOT NULL DEFAULT false,
    "practice" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" DATETIME NOT NULL,

    PRIMARY KEY ("userId", "lessonId"),
    CONSTRAINT "GrammarProgress_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "GrammarProgress_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "GrammarLesson" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "GrammarReview" (
    "userId" TEXT NOT NULL,
    "questionId" TEXT NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "wrong" INTEGER NOT NULL DEFAULT 0,
    "starred" BOOLEAN NOT NULL DEFAULT false,
    "stage" INTEGER NOT NULL DEFAULT 0,
    "due" DATETIME,
    "lastAnswer" TEXT,

    PRIMARY KEY ("userId", "questionId"),
    CONSTRAINT "GrammarReview_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "GrammarReview_questionId_fkey" FOREIGN KEY ("questionId") REFERENCES "GrammarQuestion" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "GrammarAttempt" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "setId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "itemsJson" TEXT NOT NULL,
    "answersJson" TEXT NOT NULL,
    "flagsJson" TEXT NOT NULL,
    "started" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deadline" DATETIME NOT NULL,
    "submitted" DATETIME,
    "score" REAL,
    "activeUser" TEXT,
    CONSTRAINT "GrammarAttempt_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "GrammarAttempt_setId_fkey" FOREIGN KEY ("setId") REFERENCES "GrammarSet" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "GrammarLesson_topicId_position_idx" ON "GrammarLesson"("topicId", "position");

CREATE INDEX IF NOT EXISTS "GrammarQuestion_published_topicId_idx" ON "GrammarQuestion"("published", "topicId");

CREATE INDEX IF NOT EXISTS "GrammarQuestion_lessonId_idx" ON "GrammarQuestion"("lessonId");

CREATE INDEX IF NOT EXISTS "GrammarQuestion_source_approved_idx" ON "GrammarQuestion"("source", "approved");

CREATE INDEX IF NOT EXISTS "GrammarSet_topicId_exam_idx" ON "GrammarSet"("topicId", "exam");

CREATE INDEX IF NOT EXISTS "GrammarSet_lessonId_idx" ON "GrammarSet"("lessonId");

CREATE INDEX IF NOT EXISTS "GrammarItem_questionId_idx" ON "GrammarItem"("questionId");

CREATE INDEX IF NOT EXISTS "GrammarReview_userId_due_idx" ON "GrammarReview"("userId", "due");

CREATE INDEX IF NOT EXISTS "GrammarReview_questionId_idx" ON "GrammarReview"("questionId");

CREATE UNIQUE INDEX IF NOT EXISTS "GrammarAttempt_activeUser_key" ON "GrammarAttempt"("activeUser");

CREATE INDEX IF NOT EXISTS "GrammarAttempt_userId_started_idx" ON "GrammarAttempt"("userId", "started");

CREATE INDEX IF NOT EXISTS "GrammarAttempt_submitted_deadline_idx" ON "GrammarAttempt"("submitted", "deadline");

COMMIT;
