export type BankEntryKind =
  | "income"
  | "rent"
  | "expense"
  | "advance"
  | "salary"
  | "savings_deposit"
  | "savings_withdrawal"
  | "transfer_out"
  | "transfer_in";

export type BankDirection = "in" | "out";

export interface BankEntryEmployee {
  _id: string;
  name: string;
  empId: string;
}

export interface BankEntry {
  _id: string;
  account: string;
  kind: BankEntryKind;
  direction: BankDirection;
  amount: number;
  entryDate: string;
  month: string;
  category: string;
  description: string;
  employee: BankEntryEmployee | string | null;
  source: {
    kind: "Invoice" | "Payroll" | "Bonus" | "Advance" | "Transfer" | null;
    refId: string | null;
  } | null;
  /** Set when this income was received against a row of the expected list. */
  expectedReceipt?: string | null;
  createdAt: string;
  updatedAt: string;
}

// Header summary for one month (the current month unless another was asked for).
export interface BankAccountSummary {
  id: string;
  name: string;
  month: string; // YYYY-MM
  openingBalance: number;
  currentBalance: number;
  savingsBalance: number;
}

export type ExpectedReceiptStatus = "pending" | "partial" | "received";

export interface ExpectedReceipt {
  _id: string;
  month: string; // YYYY-MM
  title: string;
  amount: number;
  note: string;
  received: number;
  remaining: number;
  surplus: number;
  status: ExpectedReceiptStatus;
  /** Money received against this row, each in the bank month the admin chose. */
  receipts: BankEntry[];
}

export interface ExpectedTotals {
  expected: number;
  received: number;
  remaining: number;
  surplus: number;
}

export type BankOutflowTotals = {
  rent: number;
  expense: number;
  advance: number;
  salary: number;
};

export interface BankMonthReport {
  year: number;
  month: number;
  key: string; // YYYY-MM
  opening: number;
  totals: {
    income: number;
    /** Income that was not received against an expected row. */
    unplannedIncome: number;
    outflows: BankOutflowTotals;
    totalOutflows: number;
    net: number;
    savingsDeposited: number;
    savingsWithdrawn: number;
    /** Balance moved between months. Not income or spending. */
    movedIn: number;
    movedOut: number;
  };
  expectedTotals: ExpectedTotals;
  expected: ExpectedReceipt[];
  closing: number;
  savingsBalance: number;
  entries: BankEntry[];
}

export interface BankYearMonth {
  month: string;
  opening: number;
  income: number;
  outflows: number;
  net: number;
  savingsDeposited: number;
  savingsWithdrawn: number;
  movedIn: number;
  movedOut: number;
  closing: number;
  expected: number;
  received: number;
  remaining: number;
}

export interface BankYearReport {
  year: number;
  months: BankYearMonth[];
}

// Manual entries only. Advances and salaries come from the Advances and Payroll pages.
export type ManualBankEntryKind = Exclude<
  BankEntryKind,
  "advance" | "salary" | "transfer_out" | "transfer_in"
>;

export interface MoveBalancePayload {
  fromMonth: string; // YYYY-MM
  toMonth: string; // YYYY-MM
  amount: number;
  moveDate?: string; // YYYY-MM-DD, the day the money moved. Defaults to today.
  note?: string;
}

export interface CreateBankEntryPayload {
  kind: ManualBankEntryKind;
  amount: number;
  entryDate: string; // YYYY-MM-DD
  /** Which month's bank it belongs to (YYYY-MM). Defaults to the entry date's month. */
  month?: string;
  category?: string;
  description?: string;
}

export type UpdateBankEntryPayload = Partial<CreateBankEntryPayload>;

export interface CreateExpectedPayload {
  month: string; // YYYY-MM
  title: string;
  amount: number;
  note?: string;
}

export interface UpdateExpectedPayload {
  title?: string;
  amount?: number;
  note?: string;
}

export interface AddReceiptPayload {
  amount: number;
  receivedDate: string; // YYYY-MM-DD
  /** Bank month the money goes into (YYYY-MM). Defaults to the row's month. */
  month?: string;
}

export const BANK_KIND_LABELS: Record<BankEntryKind, string> = {
  income: "Income received",
  rent: "Rent",
  expense: "Expense",
  advance: "Employee advance",
  salary: "Salary (cash)",
  savings_deposit: "Move to savings",
  savings_withdrawal: "Withdraw from savings",
  transfer_out: "Balance moved out",
  transfer_in: "Balance moved in",
};

export const OUTFLOW_KINDS: BankEntryKind[] = [
  "rent",
  "expense",
  "savings_deposit",
];
