ALTER TYPE "OrganizationRole" ADD VALUE 'COACH';
ALTER TYPE "AuditAction" ADD VALUE 'EMPLOYEE_ROLE_UPDATED';

CREATE UNIQUE INDEX "User_single_platform_admin" ON "User" ("platformAdmin")
WHERE "platformAdmin" = true;
