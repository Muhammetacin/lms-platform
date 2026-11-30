-- Preserve the UTC interpretation used by existing audit consumers.
ALTER TABLE "AuditEvent"
ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3)
USING "createdAt" AT TIME ZONE 'UTC';
