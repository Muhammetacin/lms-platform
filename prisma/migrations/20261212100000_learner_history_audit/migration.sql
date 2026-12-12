-- Issue #66: definitief verwijderen van inhoud met leerlinghistoriek komt in het auditlog.

-- AlterEnum
ALTER TYPE "AuditAction" ADD VALUE 'LESSON_DELETED_WITH_HISTORY';
ALTER TYPE "AuditAction" ADD VALUE 'MODULE_DELETED_WITH_HISTORY';
ALTER TYPE "AuditAction" ADD VALUE 'COURSE_DELETED_WITH_HISTORY';
