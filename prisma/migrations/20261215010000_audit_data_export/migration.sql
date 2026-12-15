-- LMS-159 (#169): an export of a member's personal data is logged in the audit log.
ALTER TYPE "AuditAction" ADD VALUE 'EMPLOYEE_DATA_EXPORTED';
