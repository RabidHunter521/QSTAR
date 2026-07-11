import { describe, expect, it } from "vitest";
import { getAllowedModules } from "../../src/lib/domain/access";
import { isUpmEmail, QstarSession } from "../../src/lib/auth/qstar-session";

it("accepts only UPM email domain", () => {
  expect(isUpmEmail("ali@upm.edu.my")).toBe(true);
  expect(isUpmEmail("ali@student.upm.edu.my")).toBe(false);
  expect(isUpmEmail("ali@gmail.com")).toBe(false);
});

it("returns one combined menu for multi-role users", () => {
  const session: QstarSession = {
    authUserId: "auth-1",
    qstarUserId: "user-1",
    email: "ali@upm.edu.my",
    roles: ["pentadbir", "peneraju", "ptj"],
    criterionIds: ["criterion-1"],
    ptjIds: ["ptj-1"],
  };

  expect(getAllowedModules(session).map((module) => module.key)).toEqual([
    "dashboard",
    "pentadbir",
    "peneraju",
    "ptj",
  ]);
});
