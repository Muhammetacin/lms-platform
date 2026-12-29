-- v2.0.41: elk lid van een school heeft een lidnummer (kolom employeeNumber). Bestaande nummers blijven staan.
ALTER TABLE "Organization" ADD COLUMN "lastMemberNumber" INTEGER NOT NULL DEFAULT 1000;

-- Een trigger, zodat elke manier om een lid aan te maken (formulier, CSV, seed, script) een nummer geeft.
-- De teller loopt alleen op: een nummer van een verwijderd lid komt niet terug.
CREATE FUNCTION assign_member_number() RETURNS trigger AS $$
DECLARE
  next_number INTEGER;
BEGIN
  LOOP
    UPDATE "Organization" SET "lastMemberNumber" = "lastMemberNumber" + 1
      WHERE "id" = NEW."organizationId" RETURNING "lastMemberNumber" INTO next_number;
    -- Onbekende school: de foreign key weigert de rij.
    EXIT WHEN next_number IS NULL;
    -- Een nummer dat de school zelf al gebruikt, slaan we over.
    IF NOT EXISTS (
      SELECT 1 FROM "OrganizationMembership"
      WHERE "organizationId" = NEW."organizationId" AND "employeeNumber" = next_number::TEXT
    ) THEN
      NEW."employeeNumber" := next_number::TEXT;
      EXIT;
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "OrganizationMembership_member_number"
BEFORE INSERT OR UPDATE OF "employeeNumber" ON "OrganizationMembership"
FOR EACH ROW WHEN (NEW."employeeNumber" IS NULL)
EXECUTE FUNCTION assign_member_number();

-- Leden zonder nummer krijgen er een, in de volgorde waarin ze lid werden.
DO $$
DECLARE
  member RECORD;
BEGIN
  FOR member IN
    SELECT "id" FROM "OrganizationMembership" WHERE "employeeNumber" IS NULL ORDER BY "createdAt", "id"
  LOOP
    UPDATE "OrganizationMembership" SET "employeeNumber" = NULL WHERE "id" = member."id";
  END LOOP;
END;
$$;
