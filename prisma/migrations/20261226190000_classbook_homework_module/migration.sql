ALTER TABLE "ClassSession" ADD COLUMN "homeworkModuleId" UUID;

CREATE INDEX "ClassSession_homeworkModuleId_idx" ON "ClassSession"("homeworkModuleId");

ALTER TABLE "ClassSession" ADD CONSTRAINT "ClassSession_homeworkModuleId_fkey"
  FOREIGN KEY ("homeworkModuleId") REFERENCES "CourseModule"("id") ON DELETE SET NULL ON UPDATE CASCADE;
