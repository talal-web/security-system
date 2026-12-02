import test from "node:test";
import assert from "node:assert/strict";

import {
  createNotificationSchema,
  updateNotificationSchema,
} from "../http/validators/notificationSchemas.js";

const valid = {
  title: "Office closed",
  message: "The office is closed on Friday.",
  recipientRoles: ["admin"],
  validFor: { value: 2, unit: "hours" },
};

test("createNotificationSchema accepts a well-formed notification", () => {
  const result = createNotificationSchema.safeParse(valid);

  assert.equal(result.success, true);
  assert.equal(result.data.href, "");
});

test("createNotificationSchema removes duplicate recipient roles", () => {
  const result = createNotificationSchema.safeParse({
    ...valid,
    recipientRoles: ["admin", "clerk", "admin"],
  });

  assert.deepEqual(result.data.recipientRoles, ["admin", "clerk"]);
});

test("createNotificationSchema requires at least one valid recipient role", () => {
  assert.equal(
    createNotificationSchema.safeParse({ ...valid, recipientRoles: [] }).success,
    false,
  );
  assert.equal(
    createNotificationSchema.safeParse({ ...valid, recipientRoles: ["owner"] })
      .success,
    false,
  );
});

test("createNotificationSchema requires a validity", () => {
  const { validFor, ...withoutValidity } = valid;

  assert.equal(validFor.value, 2);
  assert.equal(createNotificationSchema.safeParse(withoutValidity).success, false);
});

test("createNotificationSchema keeps validity between 1 hour and 30 days", () => {
  const check = (value, unit) =>
    createNotificationSchema.safeParse({ ...valid, validFor: { value, unit } })
      .success;

  assert.equal(check(0, "hours"), false);
  assert.equal(check(1, "hours"), true);
  assert.equal(check(720, "hours"), true);
  assert.equal(check(721, "hours"), false);
  assert.equal(check(30, "days"), true);
  assert.equal(check(31, "days"), false);
  assert.equal(check(1.5, "hours"), false);
});

test("createNotificationSchema only allows internal links", () => {
  const check = (href) =>
    createNotificationSchema.safeParse({ ...valid, href }).success;

  assert.equal(check("/payroll"), true);
  assert.equal(check(""), true);
  assert.equal(check("https://example.com"), false);
  assert.equal(check("//example.com"), false);
});

test("createNotificationSchema rejects an empty title or an over-long message", () => {
  assert.equal(
    createNotificationSchema.safeParse({ ...valid, title: "  " }).success,
    false,
  );
  assert.equal(
    createNotificationSchema.safeParse({ ...valid, message: "x".repeat(501) })
      .success,
    false,
  );
});

test("updateNotificationSchema needs at least one field", () => {
  assert.equal(updateNotificationSchema.safeParse({}).success, false);
  assert.equal(updateNotificationSchema.safeParse({ title: "New" }).success, true);
  assert.equal(
    updateNotificationSchema.safeParse({ validFor: { value: 40, unit: "days" } })
      .success,
    false,
  );
});
