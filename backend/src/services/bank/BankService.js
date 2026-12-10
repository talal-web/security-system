// backend/src/services/bank/BankService.js
//
// The admin's bank account: manual entries, per-month balances, the monthly
// "expected receipts" list, monthly and yearly reports, and the automatic
// entries created when payroll and advances are paid.
//
// Business rules (confirmed):
//  - Each month stands alone. It opens at 0 unless the admin enters an opening
//    amount for it. Nothing is carried over automatically.
//  - Outflows that would take a month's balance below zero are blocked.
//    Savings also reset each month: you cannot withdraw more than that month's
//    deposits.
//  - Entries can be changed in any month; every change is audit-logged.
//  - Paid payroll creates salary outflows. The bank is independent of invoices:
//    marking an invoice paid does not touch it.
//  - Each month has a list of expected receipts. Received money is recorded
//    against a row (partial and over-receipt allowed) and goes into the bank
//    month the admin chooses. Unreceived money stays on its row's month.
//  - One account for the whole company.
//
// Balances are never stored. They are derived from live entries plus the
// month's opening amount.

import mongoose from "mongoose";

import BankAccount from "../../models/BankAccount.js";
import BankMonth from "../../models/BankMonth.js";
import BankEntry, { BANK_ENTRY_KINDS } from "../../models/BankEntry.js";
import BankAuditLog from "../../models/BankAuditLog.js";
import ExpectedReceipt from "../../models/ExpectedReceipt.js";
import ApiError from "../../utils/ApiError.js";

const DEFAULT_ACCOUNT_NAME = "Company bank account";
const EMPLOYEE_KINDS = ["advance", "salary"];
const TRANSFER_KINDS = ["transfer_out", "transfer_in"];
const OUTFLOW_KINDS = ["rent", "expense", "advance", "salary"];
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

// ============================================================================
// MONEY AND DATE HELPERS
// ============================================================================

// Integer cents avoid floating-point drift when summing many entries.
const toCents = (amount) => Math.round(Number(amount) * 100);
const fromCents = (cents) => cents / 100;

const formatMoney = (cents) =>
  fromCents(cents).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

/** "YYYY-MM" of a date, in UTC. Matches how BankEntry derives its month. */
export const monthOfDate = (date) => new Date(date).toISOString().slice(0, 7);

export const monthKey = (year, month) =>
  `${year}-${String(month).padStart(2, "0")}`;

function assertMonthKey(month) {
  if (typeof month !== "string" || !MONTH_RE.test(month)) {
    throw new ApiError(400, "Month must be in YYYY-MM format");
  }
}

// ============================================================================
// TRANSACTIONS AND AUDIT
// ============================================================================

/**
 * Run fn inside a Mongo transaction. Any thrown error (including overdraft
 * and validation failures) rolls back every write made inside fn.
 */
export async function runInTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}

async function writeAudit({
  entityType,
  entityId,
  action,
  before = null,
  after = null,
  userId,
  session,
}) {
  await BankAuditLog.create(
    [
      {
        entityType,
        entityId,
        action,
        before,
        after,
        changedBy: userId,
      },
    ],
    { session },
  );
}

const snapshotEntry = (entry) => ({
  kind: entry.kind,
  direction: entry.direction,
  amount: entry.amount,
  entryDate: entry.entryDate,
  month: entry.month,
  category: entry.category,
  description: entry.description,
  employee: entry.employee ?? null,
  source: entry.source ?? null,
  expectedReceipt: entry.expectedReceipt ?? null,
  deletedAt: entry.deletedAt ?? null,
});

const snapshotExpected = (row) => ({
  month: row.month,
  title: row.title,
  amount: row.amount,
  note: row.note,
  deletedAt: row.deletedAt ?? null,
});

// ============================================================================
// ACCOUNT
// ============================================================================

/**
 * Return the company's bank account, creating it on first use. The account
 * only holds a name now; opening amounts live on BankMonth.
 */
export async function ensureAccount(userId, session) {
  const query = BankAccount.findOne({ isActive: true }).sort({ createdAt: 1 });
  if (session) query.session(session);

  const existing = await query;
  if (existing) return existing;

  const [created] = await BankAccount.create(
    [
      {
        name: DEFAULT_ACCOUNT_NAME,
        openingBalance: 0,
        openingDate: new Date(),
        createdBy: userId,
      },
    ],
    { session },
  );

  return created;
}

export async function updateAccount({ data, userId }) {
  return runInTransaction(async (session) => {
    const account = await ensureAccount(userId, session);
    const before = { name: account.name };

    if (data.name !== undefined) account.name = data.name;
    account.updatedBy = userId;
    await account.save({ session });

    await writeAudit({
      entityType: "BankAccount",
      entityId: account._id,
      action: "update",
      before,
      after: { name: account.name },
      userId,
      session,
    });

    return account;
  });
}

// ============================================================================
// MONTH TOTALS AND OVERDRAFT CHECK
// ============================================================================

function liveEntryMatch(account, extra = {}) {
  return { account: account._id, deletedAt: null, ...extra };
}

/** Sum entries by kind. Returns cents for every known kind (zero if absent). */
async function totalsByKind(match, session) {
  const aggregation = BankEntry.aggregate([
    { $match: match },
    { $group: { _id: "$kind", total: { $sum: "$amount" } } },
  ]);
  if (session) aggregation.session(session);

  const rows = await aggregation;
  const totals = Object.fromEntries(
    Object.keys(BANK_ENTRY_KINDS).map((kind) => [kind, 0]),
  );
  for (const row of rows) {
    totals[row._id] = toCents(row.total);
  }
  return totals;
}

/** Opening amount of a month in cents. A month with no record opens at 0. */
async function monthOpeningCents(account, month, session) {
  const doc = await BankMonth.findOne({ account: account._id, month })
    .session(session ?? null)
    .lean();
  return doc ? toCents(doc.openingBalance) : 0;
}

// Balance of a month = opening + income + savings withdrawn + moved in
//   - outflows - savings deposited - moved out.
function monthClosingCents(opening, kinds) {
  const outflows = OUTFLOW_KINDS.reduce((sum, k) => sum + kinds[k], 0);
  return (
    opening +
    kinds.income +
    kinds.savings_withdrawal +
    kinds.transfer_in -
    outflows -
    kinds.savings_deposit -
    kinds.transfer_out
  );
}

/**
 * Throw if any of the given months would end below zero after the proposed
 * change is applied.
 *
 * Entry dates are only a record, not an order of events: an entry counts in its
 * bank month whatever its date. So each month is checked as a whole, from its
 * opening amount plus everything in the month minus everything out. Savings are
 * checked the same way: a month cannot withdraw more than it deposited.
 *
 * Pass `proposed` for a create or update, and `excludeEntryId` for an entry
 * that is being replaced or deleted. `months` lists every month the change
 * touches (an edit that moves an entry touches both the old and new month).
 */
async function assertNoOverdraft({
  account,
  session,
  months,
  excludeEntryId = null,
  proposed = null,
}) {
  for (const month of new Set(months)) {
    const query = BankEntry.find(liveEntryMatch(account, { month })).select(
      "_id kind direction amount",
    );
    if (session) query.session(session);

    const entries = await query.lean();

    const events = entries
      .filter(
        (entry) => !excludeEntryId || String(entry._id) !== String(excludeEntryId),
      )
      .map((entry) => ({
        kind: entry.kind,
        direction: entry.direction,
        cents: toCents(entry.amount),
      }));

    if (proposed && proposed.month === month) {
      events.push({
        kind: proposed.kind,
        direction: BANK_ENTRY_KINDS[proposed.kind],
        cents: toCents(proposed.amount),
      });
    }

    let balance = await monthOpeningCents(account, month, session);
    let saved = 0;

    for (const event of events) {
      balance += event.direction === "in" ? event.cents : -event.cents;

      if (event.kind === "savings_deposit") saved += event.cents;
      if (event.kind === "savings_withdrawal") saved -= event.cents;
    }

    if (balance < 0) {
      throw new ApiError(
        400,
        `Insufficient bank balance for ${month}. This would leave the month at ${formatMoney(balance)}.`,
      );
    }

    if (saved < 0) {
      throw new ApiError(
        400,
        `Not enough saved in ${month}. This withdrawal would take that month's savings below zero.`,
      );
    }
  }
}

/**
 * Summary for the header: the account name plus the balance of the current
 * month (or of the month asked for).
 */
export async function getAccountSummary({ userId, month }) {
  const account = await ensureAccount(userId);
  const key = month ?? monthOfDate(new Date());
  assertMonthKey(key);

  const [opening, kinds] = await Promise.all([
    monthOpeningCents(account, key),
    totalsByKind(liveEntryMatch(account, { month: key })),
  ]);

  return {
    id: account._id,
    name: account.name,
    month: key,
    openingBalance: fromCents(opening),
    currentBalance: fromCents(monthClosingCents(opening, kinds)),
    savingsBalance: fromCents(kinds.savings_deposit - kinds.savings_withdrawal),
  };
}

/**
 * Set the opening amount of one month. Allowed at any time, including after
 * the month has entries: the month is re-checked and the change is rejected if
 * it would make existing spending invalid.
 */
export async function setMonthOpening({ year, month, openingBalance, userId }) {
  const key = monthKey(year, month);

  return runInTransaction(async (session) => {
    const account = await ensureAccount(userId, session);

    let doc = await BankMonth.findOne({ account: account._id, month: key }).session(
      session,
    );
    const before = doc
      ? { month: key, openingBalance: doc.openingBalance }
      : { month: key, openingBalance: 0 };

    if (doc) {
      doc.openingBalance = openingBalance;
      doc.updatedBy = userId;
    } else {
      doc = new BankMonth({
        account: account._id,
        month: key,
        openingBalance,
        createdBy: userId,
      });
    }

    const isNew = doc.isNew;
    await doc.save({ session });
    await assertNoOverdraft({ account, session, months: [key] });

    await writeAudit({
      entityType: "BankMonth",
      entityId: doc._id,
      action: isNew ? "create" : "update",
      before,
      after: { month: key, openingBalance: doc.openingBalance },
      userId,
      session,
    });

    return doc;
  });
}

// ============================================================================
// ENTRIES
// ============================================================================

// Advances and salaries are created only by the Advances and Payroll flows.
function assertManualKind(kind) {
  if (EMPLOYEE_KINDS.includes(kind)) {
    throw new ApiError(
      400,
      "Advances and salaries are recorded from the Advances and Payroll pages, not here",
    );
  }
  if (TRANSFER_KINDS.includes(kind)) {
    throw new ApiError(
      400,
      "Moving money between months is done with the Move balance action",
    );
  }
}

async function findLiveEntry(id, session) {
  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError(400, "Invalid entry ID");
  }

  const entry = await BankEntry.findOne({ _id: id, deletedAt: null }).session(session);
  if (!entry) {
    throw new ApiError(404, "Bank entry not found");
  }

  if (entry.source?.kind === "Transfer") {
    throw new ApiError(
      400,
      "This entry is part of a balance moved between months. Undo the move instead of changing one side",
    );
  }

  if (entry.source?.kind) {
    throw new ApiError(
      400,
      "Entries created from payroll or advances are managed from their source record and cannot be changed here",
    );
  }

  return entry;
}

async function findLiveExpected(id, session) {
  if (!mongoose.isValidObjectId(id)) {
    throw new ApiError(400, "Invalid expected receipt ID");
  }

  const row = await ExpectedReceipt.findOne({ _id: id, deletedAt: null }).session(
    session,
  );
  if (!row) {
    throw new ApiError(404, "Expected receipt not found");
  }
  return row;
}

/**
 * Record a manual entry: income received, or an outflow such as rent,
 * an expense, or a savings movement. `month` picks the month's bank and
 * defaults to the month of the entry date.
 */
export async function createEntry({ data, userId }) {
  return runInTransaction(async (session) => {
    const account = await ensureAccount(userId, session);
    assertManualKind(data.kind);

    const entry = new BankEntry({
      account: account._id,
      kind: data.kind,
      amount: data.amount,
      entryDate: data.entryDate,
      month: data.month ?? monthOfDate(data.entryDate),
      category: data.category ?? "",
      description: data.description ?? "",
      createdBy: userId,
    });

    await entry.validate();
    await assertNoOverdraft({
      account,
      session,
      months: [entry.month],
      proposed: entry,
    });

    await entry.save({ session });

    await writeAudit({
      entityType: "BankEntry",
      entityId: entry._id,
      action: "create",
      after: snapshotEntry(entry),
      userId,
      session,
    });

    return entry;
  });
}

export async function updateEntry({ id, data, userId }) {
  return runInTransaction(async (session) => {
    const entry = await findLiveEntry(id, session);
    const account = await BankAccount.findById(entry.account).session(session);
    const before = snapshotEntry(entry);
    const oldMonth = entry.month;

    if (data.kind !== undefined) assertManualKind(data.kind);
    if (EMPLOYEE_KINDS.includes(entry.kind)) {
      throw new ApiError(
        400,
        "This entry is an advance or salary and must be changed from the Advances or Payroll page",
      );
    }
    if (entry.expectedReceipt && data.kind !== undefined && data.kind !== "income") {
      throw new ApiError(
        400,
        "This entry is money received against an expected receipt, so it must stay income",
      );
    }

    if (data.kind !== undefined) entry.kind = data.kind;
    if (data.amount !== undefined) entry.amount = data.amount;
    if (data.entryDate !== undefined) entry.entryDate = data.entryDate;
    if (data.category !== undefined) entry.category = data.category;
    if (data.description !== undefined) entry.description = data.description;

    // The date is only a record. The entry stays in its bank month unless a
    // month is sent explicitly.
    if (data.month !== undefined) entry.month = data.month;
    entry.updatedBy = userId;

    await entry.validate();
    await assertNoOverdraft({
      account,
      session,
      months: [oldMonth, entry.month],
      excludeEntryId: entry._id,
      proposed: entry,
    });

    await entry.save({ session });

    await writeAudit({
      entityType: "BankEntry",
      entityId: entry._id,
      action: "update",
      before,
      after: snapshotEntry(entry),
      userId,
      session,
    });

    return entry;
  });
}

/**
 * Soft delete. The row stays for the audit trail, and is excluded from every
 * balance and report.
 */
export async function deleteEntry({ id, userId }) {
  return runInTransaction(async (session) => {
    const entry = await findLiveEntry(id, session);
    const account = await BankAccount.findById(entry.account).session(session);
    const before = snapshotEntry(entry);

    entry.deletedAt = new Date();
    entry.deletedBy = userId;

    await assertNoOverdraft({
      account,
      session,
      months: [entry.month],
      excludeEntryId: entry._id,
      proposed: null,
    });

    await entry.save({ session });

    await writeAudit({
      entityType: "BankEntry",
      entityId: entry._id,
      action: "delete",
      before,
      userId,
      session,
    });

    return entry;
  });
}

// ============================================================================
// MOVE BALANCE BETWEEN MONTHS
// ============================================================================

// Today as UTC midnight, the same form entry dates are stored in.
const utcToday = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
};

/**
 * Move leftover balance from one month to another, as a linked pair:
 *  - the source month gets a "transfer_out" entry,
 *  - the target month gets a "transfer_in" entry.
 * Both are dated the day the money actually moved (`moveDate`, default today),
 * while `month` puts each one in its own month's balance. The overdraft check
 * works on month totals, so the date does not change it.
 * Both share source.refId, so they are changed or undone together.
 * The move is blocked if the source month cannot cover the amount.
 */
export async function moveBalance({ data, userId }) {
  assertMonthKey(data.fromMonth);
  assertMonthKey(data.toMonth);
  if (data.fromMonth === data.toMonth) {
    throw new ApiError(400, "Choose two different months");
  }

  return runInTransaction(async (session) => {
    const account = await ensureAccount(userId, session);
    const transferId = new mongoose.Types.ObjectId();
    const source = { kind: "Transfer", refId: transferId };
    const note = data.note ? ` - ${data.note}` : "";
    // Both entries carry the actual date of the move. Their `month` decides
    // which month's balance each one belongs to.
    const moveDate = data.moveDate ?? utcToday();

    const out = new BankEntry({
      account: account._id,
      kind: "transfer_out",
      amount: data.amount,
      entryDate: moveDate,
      month: data.fromMonth,
      category: "Moved balance",
      description: `Moved to ${data.toMonth}${note}`,
      source,
      createdBy: userId,
    });
    await out.validate();
    await assertNoOverdraft({
      account,
      session,
      months: [out.month],
      proposed: out,
    });
    await out.save({ session });

    const incoming = new BankEntry({
      account: account._id,
      kind: "transfer_in",
      amount: data.amount,
      entryDate: moveDate,
      month: data.toMonth,
      category: "Moved balance",
      description: `Moved from ${data.fromMonth}${note}`,
      source,
      createdBy: userId,
    });
    await incoming.validate();
    await incoming.save({ session });

    for (const entry of [out, incoming]) {
      await writeAudit({
        entityType: "BankEntry",
        entityId: entry._id,
        action: "create",
        after: snapshotEntry(entry),
        userId,
        session,
      });
    }

    return { transferId, out, in: incoming };
  });
}

/**
 * Undo a move: removes both entries together. Blocked if the target month has
 * already spent the money it received.
 */
export async function undoTransfer({ transferId, userId }) {
  if (!mongoose.isValidObjectId(transferId)) {
    throw new ApiError(400, "Invalid transfer ID");
  }

  return runInTransaction(async (session) => {
    const entries = await BankEntry.find({
      "source.kind": "Transfer",
      "source.refId": transferId,
      deletedAt: null,
    }).session(session);

    if (entries.length === 0) {
      throw new ApiError(404, "Transfer not found");
    }

    const account = await BankAccount.findById(entries[0].account).session(session);

    for (const entry of entries) {
      const before = snapshotEntry(entry);

      await assertNoOverdraft({
        account,
        session,
        months: [entry.month],
        excludeEntryId: entry._id,
        proposed: null,
      });

      entry.deletedAt = new Date();
      entry.deletedBy = userId;
      await entry.save({ session });

      await writeAudit({
        entityType: "BankEntry",
        entityId: entry._id,
        action: "delete",
        before,
        userId,
        session,
      });
    }

    return { transferId, removed: entries.length };
  });
}

// ============================================================================
// EXPECTED RECEIPTS (the month's "money I expect to receive" list)
// ============================================================================

/** Money received per expected row, in cents. Map of rowId -> cents. */
async function receivedByRow(rowIds, session) {
  if (rowIds.length === 0) return new Map();

  const aggregation = BankEntry.aggregate([
    { $match: { deletedAt: null, expectedReceipt: { $in: rowIds } } },
    { $group: { _id: "$expectedReceipt", total: { $sum: "$amount" } } },
  ]);
  if (session) aggregation.session(session);

  const rows = await aggregation;
  return new Map(rows.map((row) => [String(row._id), toCents(row.total)]));
}

function describeExpected(row, receivedCents) {
  const amountCents = toCents(row.amount);
  const remaining = Math.max(amountCents - receivedCents, 0);
  const surplus = Math.max(receivedCents - amountCents, 0);

  let status = "pending";
  if (receivedCents > 0 && remaining > 0) status = "partial";
  if (receivedCents > 0 && remaining === 0) status = "received";

  return {
    ...row,
    received: fromCents(receivedCents),
    remaining: fromCents(remaining),
    surplus: fromCents(surplus),
    status,
  };
}

export async function createExpected({ data, userId }) {
  assertMonthKey(data.month);

  return runInTransaction(async (session) => {
    const account = await ensureAccount(userId, session);

    const row = new ExpectedReceipt({
      account: account._id,
      month: data.month,
      title: data.title,
      amount: data.amount,
      note: data.note ?? "",
      createdBy: userId,
    });

    await row.save({ session });

    await writeAudit({
      entityType: "ExpectedReceipt",
      entityId: row._id,
      action: "create",
      after: snapshotExpected(row),
      userId,
      session,
    });

    return row;
  });
}

export async function updateExpected({ id, data, userId }) {
  return runInTransaction(async (session) => {
    const row = await findLiveExpected(id, session);
    const before = snapshotExpected(row);

    if (data.amount !== undefined) {
      const received = (await receivedByRow([row._id], session)).get(String(row._id)) ?? 0;
      if (toCents(data.amount) < received) {
        throw new ApiError(
          400,
          `Expected amount cannot be less than the ${formatMoney(received)} already received`,
        );
      }
      row.amount = data.amount;
    }

    if (data.title !== undefined) row.title = data.title;
    if (data.note !== undefined) row.note = data.note;

    row.updatedBy = userId;
    await row.save({ session });

    await writeAudit({
      entityType: "ExpectedReceipt",
      entityId: row._id,
      action: "update",
      before,
      after: snapshotExpected(row),
      userId,
      session,
    });

    return row;
  });
}

export async function deleteExpected({ id, userId }) {
  return runInTransaction(async (session) => {
    const row = await findLiveExpected(id, session);

    const received = (await receivedByRow([row._id], session)).get(String(row._id)) ?? 0;
    if (received > 0) {
      throw new ApiError(
        400,
        "This expected receipt has money received against it and cannot be deleted",
      );
    }

    const before = snapshotExpected(row);
    row.deletedAt = new Date();
    row.deletedBy = userId;
    await row.save({ session });

    await writeAudit({
      entityType: "ExpectedReceipt",
      entityId: row._id,
      action: "delete",
      before,
      userId,
      session,
    });

    return row;
  });
}

/**
 * Record money received against an expected row. Creates an income entry in
 * the chosen bank month (default: the row's month). Partial and over-receipt
 * are both allowed.
 */
export async function addReceipt({ id, data, userId }) {
  return runInTransaction(async (session) => {
    const row = await findLiveExpected(id, session);
    const account = await ensureAccount(userId, session);

    const entry = new BankEntry({
      account: account._id,
      kind: "income",
      amount: data.amount,
      entryDate: data.receivedDate,
      month: data.month ?? row.month,
      category: "Expected receipt",
      description: `Received: ${row.title}`,
      expectedReceipt: row._id,
      createdBy: userId,
    });

    await entry.validate();
    await entry.save({ session });

    await writeAudit({
      entityType: "BankEntry",
      entityId: entry._id,
      action: "create",
      after: snapshotEntry(entry),
      userId,
      session,
    });

    return entry;
  });
}

// ============================================================================
// AUTOMATIC ENTRIES (called from payroll and advance flows, inside their transaction)
// ============================================================================

/**
 * Record a paid payroll run as a salary outflow for its net amount.
 * Blocks (throws) if that month's bank cannot cover it, which rolls back the
 * payroll payment too. Idempotent per payroll run.
 */
export async function recordPayrollSalary({ payroll, userId, session }) {
  const existing = await BankEntry.findOne({
    "source.kind": "Payroll",
    "source.refId": payroll._id,
    deletedAt: null,
  }).session(session);
  if (existing) return existing;

  if (toCents(payroll.netSalary) <= 0) return null;

  const account = await ensureAccount(userId, session);
  const entryDate = payroll.paidAt ?? new Date();

  const period = `${String(payroll.month).padStart(2, "0")}/${payroll.year}`;

  const entry = new BankEntry({
    account: account._id,
    kind: "salary",
    amount: payroll.netSalary,
    entryDate,
    category: "Salary",
    description: `Salary for ${period}`,
    employee: payroll.employee,
    source: { kind: "Payroll", refId: payroll._id },
    createdBy: userId,
  });

  await entry.validate();
  await assertNoOverdraft({
    account,
    session,
    months: [entry.month],
    proposed: entry,
  });
  await entry.save({ session });

  await writeAudit({
    entityType: "BankEntry",
    entityId: entry._id,
    action: "create",
    after: snapshotEntry(entry),
    userId,
    session,
  });

  return entry;
}

/**
 * Remove the salary outflow created by recordPayrollSalary when a payroll is
 * reverted from paid to finalized. Soft delete + audit log, same as any other
 * bank delete. Call inside the same transaction as the Payroll write.
 * Returns the removed entry, or null when the payroll had none (net salary 0).
 */
export async function removePayrollSalary({ payroll, userId, session }) {
  const existing = await BankEntry.findOne({
    "source.kind": "Payroll",
    "source.refId": payroll._id,
    deletedAt: null,
  }).session(session);
  if (!existing) return null;

  const account = await ensureAccount(userId, session);
  const before = snapshotEntry(existing);

  await assertNoOverdraft({
    account,
    session,
    months: [existing.month],
    excludeEntryId: existing._id,
    proposed: null,
  });

  existing.deletedAt = new Date();
  existing.deletedBy = userId;
  await existing.save({ session });

  await writeAudit({
    entityType: "BankEntry",
    entityId: existing._id,
    action: "delete",
    before,
    userId,
    session,
  });

  return existing;
}

/**
 * Keep the bank outflow for an employee advance in step with the Advance record.
 *
 * Rules:
 *  - The cash leaves the bank when the advance is given, and stays out until it
 *    is cancelled. Deductions from salary do not create bank entries; they reduce
 *    the salary paid, which is already recorded as a salary outflow.
 *  - Cancelled advances have their bank entry removed.
 *  - An advance the month's bank cannot cover is blocked (throws), which rolls
 *    back the advance change as well.
 *
 * Call inside the same transaction as the Advance write.
 */
export async function syncAdvanceOutflow({
  advance,
  userId,
  session,
  createIfMissing = false,
}) {
  const existing = await BankEntry.findOne({
    "source.kind": "Advance",
    "source.refId": advance._id,
    deletedAt: null,
  }).session(session);

  const account = await ensureAccount(userId, session);
  const entryDate = new Date(advance.advanceDate ?? new Date());
  const shouldExist = advance.status !== "cancelled";

  if (!shouldExist) {
    if (existing) {
      const before = snapshotEntry(existing);

      await assertNoOverdraft({
        account,
        session,
        months: [existing.month],
        excludeEntryId: existing._id,
        proposed: null,
      });

      existing.deletedAt = new Date();
      existing.deletedBy = userId;
      await existing.save({ session });

      await writeAudit({
        entityType: "BankEntry",
        entityId: existing._id,
        action: "delete",
        before,
        userId,
        session,
      });
    }
    return null;
  }

  // Advances recorded before the bank feature have no linked entry. Editing
  // them must not start a cash outflow now, so entries are only created when
  // the advance itself is being created.
  if (!existing && !createIfMissing) {
    return null;
  }

  if (existing) {
    const before = snapshotEntry(existing);
    const oldMonth = existing.month;

    existing.amount = advance.amount;
    existing.entryDate = entryDate;
    existing.month = monthOfDate(entryDate);
    existing.employee = advance.employee;
    existing.description = advance.description
      ? `Advance: ${advance.description}`
      : "Employee advance";
    existing.updatedBy = userId;

    await existing.validate();
    await assertNoOverdraft({
      account,
      session,
      months: [oldMonth, existing.month],
      excludeEntryId: existing._id,
      proposed: existing,
    });
    await existing.save({ session });

    await writeAudit({
      entityType: "BankEntry",
      entityId: existing._id,
      action: "update",
      before,
      after: snapshotEntry(existing),
      userId,
      session,
    });

    return existing;
  }

  const entry = new BankEntry({
    account: account._id,
    kind: "advance",
    amount: advance.amount,
    entryDate,
    category: "Employee advance",
    description: advance.description
      ? `Advance: ${advance.description}`
      : "Employee advance",
    employee: advance.employee,
    source: { kind: "Advance", refId: advance._id },
    createdBy: userId,
  });

  await entry.validate();
  await assertNoOverdraft({
    account,
    session,
    months: [entry.month],
    proposed: entry,
  });
  await entry.save({ session });

  await writeAudit({
    entityType: "BankEntry",
    entityId: entry._id,
    action: "create",
    after: snapshotEntry(entry),
    userId,
    session,
  });

  return entry;
}

// ============================================================================
// REPORTS
// ============================================================================

const emptyKindRow = () => ({
  income: 0,
  rent: 0,
  expense: 0,
  advance: 0,
  salary: 0,
  savings_deposit: 0,
  savings_withdrawal: 0,
  transfer_out: 0,
  transfer_in: 0,
});

/**
 * Full picture of one month: its opening amount, each category, savings
 * movements, closing balance, the expected-receipts list with received and
 * remaining, unplanned income, and every entry banked in the month.
 */
export async function getMonthlyReport({ year, month, userId }) {
  const account = await ensureAccount(userId);
  const key = monthKey(year, month);

  const [opening, kinds, unplanned, entries, expectedRows] = await Promise.all([
    monthOpeningCents(account, key),
    totalsByKind(liveEntryMatch(account, { month: key })),
    totalsByKind(
      liveEntryMatch(account, { month: key, kind: "income", expectedReceipt: null }),
    ),
    BankEntry.find(liveEntryMatch(account, { month: key }))
      .sort({ entryDate: -1, _id: -1 })
      .populate("employee", "name empId")
      .lean(),
    ExpectedReceipt.find({ account: account._id, month: key, deletedAt: null })
      .sort({ createdAt: 1 })
      .lean(),
  ]);

  const rowIds = expectedRows.map((row) => row._id);
  const [received, receiptEntries] = await Promise.all([
    receivedByRow(rowIds),
    rowIds.length
      ? BankEntry.find({ deletedAt: null, expectedReceipt: { $in: rowIds } })
          .sort({ entryDate: -1, _id: -1 })
          .lean()
      : [],
  ]);

  const receiptsByRow = new Map();
  for (const receipt of receiptEntries) {
    const list = receiptsByRow.get(String(receipt.expectedReceipt)) ?? [];
    list.push(receipt);
    receiptsByRow.set(String(receipt.expectedReceipt), list);
  }

  const expected = expectedRows.map((row) => ({
    ...describeExpected(row, received.get(String(row._id)) ?? 0),
    receipts: receiptsByRow.get(String(row._id)) ?? [],
  }));

  const sumOf = (field) =>
    expected.reduce((sum, row) => sum + toCents(row[field]), 0);

  const outflows = Object.fromEntries(OUTFLOW_KINDS.map((k) => [k, kinds[k]]));
  const totalOutflows = OUTFLOW_KINDS.reduce((sum, k) => sum + kinds[k], 0);
  const closing = monthClosingCents(opening, kinds);

  return {
    year,
    month,
    key,
    opening: fromCents(opening),
    totals: {
      income: fromCents(kinds.income),
      unplannedIncome: fromCents(unplanned.income),
      outflows: Object.fromEntries(
        Object.entries(outflows).map(([k, v]) => [k, fromCents(v)]),
      ),
      totalOutflows: fromCents(totalOutflows),
      // Result of the month: income minus spending. Savings are excluded.
      net: fromCents(kinds.income - totalOutflows),
      savingsDeposited: fromCents(kinds.savings_deposit),
      savingsWithdrawn: fromCents(kinds.savings_withdrawal),
      // Balance moved between months. Not income or spending.
      movedIn: fromCents(kinds.transfer_in),
      movedOut: fromCents(kinds.transfer_out),
    },
    expectedTotals: {
      expected: fromCents(sumOf("amount")),
      received: fromCents(sumOf("received")),
      remaining: fromCents(sumOf("remaining")),
      surplus: fromCents(sumOf("surplus")),
    },
    expected,
    closing: fromCents(closing),
    savingsBalance: fromCents(kinds.savings_deposit - kinds.savings_withdrawal),
    entries,
  };
}

/**
 * Twelve-month overview for charts. Every month stands alone and opens at its
 * own opening amount (0 if none was entered).
 */
export async function getYearSummary({ year, userId }) {
  const account = await ensureAccount(userId);

  const from = monthKey(year, 1);
  const to = monthKey(year, 12);

  const [rows, openings, expectedRows] = await Promise.all([
    BankEntry.aggregate([
      {
        $match: {
          account: account._id,
          deletedAt: null,
          month: { $gte: from, $lte: to },
        },
      },
      {
        $group: {
          _id: { month: "$month", kind: "$kind" },
          total: { $sum: "$amount" },
        },
      },
    ]),
    BankMonth.find({ account: account._id, month: { $gte: from, $lte: to } }).lean(),
    ExpectedReceipt.find({
      account: account._id,
      deletedAt: null,
      month: { $gte: from, $lte: to },
    }).lean(),
  ]);

  const received = await receivedByRow(expectedRows.map((row) => row._id));

  const byMonth = new Map();
  for (const row of rows) {
    if (!byMonth.has(row._id.month)) byMonth.set(row._id.month, emptyKindRow());
    byMonth.get(row._id.month)[row._id.kind] = toCents(row.total);
  }

  const openingByMonth = new Map(
    openings.map((doc) => [doc.month, toCents(doc.openingBalance)]),
  );

  const expectedByMonth = new Map();
  for (const row of expectedRows) {
    const described = describeExpected(row, received.get(String(row._id)) ?? 0);
    const agg = expectedByMonth.get(row.month) ?? {
      expected: 0,
      received: 0,
      remaining: 0,
    };
    agg.expected += toCents(described.amount);
    agg.received += toCents(described.received);
    agg.remaining += toCents(described.remaining);
    expectedByMonth.set(row.month, agg);
  }

  const months = [];
  for (let month = 1; month <= 12; month++) {
    const key = monthKey(year, month);
    const kinds = byMonth.get(key) ?? emptyKindRow();
    const opening = openingByMonth.get(key) ?? 0;
    const outflows = OUTFLOW_KINDS.reduce((sum, k) => sum + kinds[k], 0);
    const exp = expectedByMonth.get(key) ?? { expected: 0, received: 0, remaining: 0 };

    months.push({
      month: key,
      opening: fromCents(opening),
      income: fromCents(kinds.income),
      outflows: fromCents(outflows),
      net: fromCents(kinds.income - outflows),
      savingsDeposited: fromCents(kinds.savings_deposit),
      savingsWithdrawn: fromCents(kinds.savings_withdrawal),
      movedIn: fromCents(kinds.transfer_in),
      movedOut: fromCents(kinds.transfer_out),
      closing: fromCents(monthClosingCents(opening, kinds)),
      expected: fromCents(exp.expected),
      received: fromCents(exp.received),
      remaining: fromCents(exp.remaining),
    });
  }

  return { year, months };
}

// ============================================================================
// AUDIT
// ============================================================================

export async function listAuditLogs({ entityId, limit = 100 }) {
  const filter = {};
  if (entityId) {
    if (!mongoose.isValidObjectId(entityId)) {
      throw new ApiError(400, "Invalid entity ID");
    }
    filter.entityId = entityId;
  }

  return BankAuditLog.find(filter)
    .sort({ changedAt: -1 })
    .limit(Math.min(Number(limit) || 100, 200))
    .populate("changedBy", "name role")
    .lean();
}
