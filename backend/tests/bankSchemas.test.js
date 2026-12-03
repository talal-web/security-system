import test from "node:test";
import assert from "node:assert/strict";

import {
  createBankEntrySchema,
  monthOpeningSchema,
  createExpectedSchema,
  updateExpectedSchema,
  addReceiptSchema,
} from "../http/validators/bankSchemas.js";

test("entry accepts an explicit bank month and rejects a bad one", () => {
  const ok = createBankEntrySchema.safeParse({
    kind: "income",
    amount: "100",
    entryDate: "2026-06-03",
    month: "2026-05",
  });
  assert.equal(ok.success, true);

  const bad = createBankEntrySchema.safeParse({
    kind: "income",
    amount: "100",
    entryDate: "2026-06-03",
    month: "2026-13",
  });
  assert.equal(bad.success, false);
});

test("entry still rejects advance and salary kinds", () => {
  const result = createBankEntrySchema.safeParse({
    kind: "salary",
    amount: "100",
    entryDate: "2026-06-03",
  });
  assert.equal(result.success, false);
});

test("month opening allows zero but not negative", () => {
  assert.equal(monthOpeningSchema.safeParse({ openingBalance: 0 }).success, true);
  assert.equal(monthOpeningSchema.safeParse({ openingBalance: "5000.50" }).success, true);
  assert.equal(monthOpeningSchema.safeParse({ openingBalance: -1 }).success, false);
});

test("expected receipt needs a month, title and positive amount", () => {
  const ok = createExpectedSchema.safeParse({
    month: "2026-05",
    title: "Client A",
    amount: "10000",
  });
  assert.equal(ok.success, true);

  assert.equal(
    createExpectedSchema.safeParse({ month: "2026-05", title: " ", amount: 5 }).success,
    false,
  );
  assert.equal(
    createExpectedSchema.safeParse({ month: "2026-05", title: "A", amount: 0 }).success,
    false,
  );
  assert.equal(
    createExpectedSchema.safeParse({ month: "May", title: "A", amount: 5 }).success,
    false,
  );
});

test("expected receipt update needs a real field, and has no invoice link", () => {
  assert.equal(updateExpectedSchema.safeParse({ title: "Rent" }).success, true);
  assert.equal(updateExpectedSchema.safeParse({}).success, false);
  assert.equal(updateExpectedSchema.safeParse({ invoiceId: null }).success, false);
});

test("receipt takes a received date and optional bank month", () => {
  const ok = addReceiptSchema.safeParse({
    amount: "4000",
    receivedDate: "2026-06-03",
    month: "2026-06",
  });
  assert.equal(ok.success, true);
  assert.equal(
    addReceiptSchema.safeParse({ amount: "4000", receivedDate: "03/06/2026" }).success,
    false,
  );
});
