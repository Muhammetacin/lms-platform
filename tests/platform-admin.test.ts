import assert from "node:assert/strict";
import test from "node:test";
import { assignableEmployeeRole, canChangeEmployeeRole } from "../src/lib/employee-role-policy.ts";
import { effectiveOrganizationRole } from "../src/lib/platform-admin-access.ts";

test("the platform administrator acts as directeur in every school", () => {
  assert.equal(effectiveOrganizationRole(null, true), "OWNER");
  assert.equal(effectiveOrganizationRole("MEMBER", true), "OWNER");
  assert.equal(effectiveOrganizationRole("COACH", false), "COACH");
  assert.equal(effectiveOrganizationRole(null, false), null);
});

test("only the platform administrator may appoint or change a directeur", () => {
  assert.equal(assignableEmployeeRole("OWNER"), false);
  assert.equal(assignableEmployeeRole("OWNER", true), true);
  assert.equal(canChangeEmployeeRole("OWNER", "OWNER"), false);
  assert.equal(canChangeEmployeeRole("OWNER", "OWNER", true), true);
  assert.equal(canChangeEmployeeRole("OWNER", "ADMIN"), true);
  assert.equal(canChangeEmployeeRole("ADMIN", "ADMIN"), false);
  assert.equal(canChangeEmployeeRole("COACH", "MEMBER"), false);
});
