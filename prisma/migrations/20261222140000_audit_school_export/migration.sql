-- LMS-180 (#259): a download of all data of a school is logged in the audit log.
ALTER TYPE "AuditAction" ADD VALUE 'ORGANIZATION_DATA_EXPORTED';
