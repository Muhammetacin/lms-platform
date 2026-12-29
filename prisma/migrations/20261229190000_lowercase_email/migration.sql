-- v2.0.40: hoofdletters in een e-mailadres maken geen verschil meer; de app bewaart en zoekt voortaan in kleine letters.
-- Bestaan twee accounts die alleen in hoofdletters verschillen, dan blijven die ongewijzigd (zie docs/database.md).
UPDATE "User" AS u
SET "email" = lower(u."email"), "updatedAt" = CURRENT_TIMESTAMP
WHERE u."email" <> lower(u."email")
  AND NOT EXISTS (SELECT 1 FROM "User" AS other WHERE other."id" <> u."id" AND lower(other."email") = lower(u."email"));
