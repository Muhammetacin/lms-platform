ALTER TABLE "Lesson" ADD COLUMN "richContent" JSONB;
ALTER TABLE "Lesson" ADD CONSTRAINT "Lesson_rich_content_check" CHECK (
  "richContent" IS NULL OR ("type" = 'TEXT' AND "textContent" IS NOT NULL)
);

CREATE TABLE "LessonImage" (
  "id" UUID NOT NULL,
  "lessonId" UUID NOT NULL,
  "mediaType" TEXT NOT NULL,
  "bytes" BYTEA NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "LessonImage_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "LessonImage_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "LessonImage_lessonId_idx" ON "LessonImage"("lessonId");
