CREATE TABLE "LessonUpload" (
    "lessonId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "mediaType" TEXT NOT NULL,
    "altText" TEXT,
    "bytes" BYTEA NOT NULL,
    CONSTRAINT "LessonUpload_pkey" PRIMARY KEY ("lessonId"),
    CONSTRAINT "LessonUpload_lessonId_fkey" FOREIGN KEY ("lessonId")
        REFERENCES "Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
