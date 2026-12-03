import api from "@/lib/axios";
import { getApiErrorMessage } from "@/lib/apiError";

import type {
  BankAccountSummary,
  BankEntry,
  BankMonthReport,
  BankYearReport,
  AddReceiptPayload,
  CreateBankEntryPayload,
  CreateExpectedPayload,
  MoveBalancePayload,
  UpdateBankEntryPayload,
  UpdateExpectedPayload,
} from "@/types/bank";

async function request<T>(run: () => Promise<{ data: T }>): Promise<T> {
  try {
    const res = await run();
    return res.data;
  } catch (error) {
    throw new Error(getApiErrorMessage(error));
  }
}

export function getBankAccount(month?: string) {
  return request<{ success: true; data: BankAccountSummary }>(() =>
    api.get("/bank/account", { params: month ? { month } : undefined }),
  );
}

export function setBankMonthOpening(
  year: number,
  month: number,
  openingBalance: number,
) {
  return request<{ success: true; data: unknown }>(() =>
    api.put(`/bank/months/${year}/${month}/opening`, { openingBalance }),
  );
}

export function createExpectedReceipt(payload: CreateExpectedPayload) {
  return request<{ success: true; data: unknown }>(() =>
    api.post("/bank/expected", payload),
  );
}

export function updateExpectedReceipt(id: string, payload: UpdateExpectedPayload) {
  return request<{ success: true; data: unknown }>(() =>
    api.patch(`/bank/expected/${id}`, payload),
  );
}

export function deleteExpectedReceipt(id: string) {
  return request<{ success: true }>(() => api.delete(`/bank/expected/${id}`));
}

export function addExpectedReceipt(id: string, payload: AddReceiptPayload) {
  return request<{ success: true; data: BankEntry }>(() =>
    api.post(`/bank/expected/${id}/receipts`, payload),
  );
}

export function getBankMonth(year: number, month: number) {
  return request<{ success: true; data: BankMonthReport }>(() =>
    api.get(`/bank/reports/months/${year}/${month}`),
  );
}

export function getBankYear(year: number) {
  return request<{ success: true; data: BankYearReport }>(() =>
    api.get(`/bank/reports/years/${year}`),
  );
}

export function createBankEntry(payload: CreateBankEntryPayload) {
  return request<{ success: true; data: BankEntry }>(() =>
    api.post("/bank/entries", payload),
  );
}

export function updateBankEntry(id: string, payload: UpdateBankEntryPayload) {
  return request<{ success: true; data: BankEntry }>(() =>
    api.patch(`/bank/entries/${id}`, payload),
  );
}

export function deleteBankEntry(id: string) {
  return request<{ success: true }>(() => api.delete(`/bank/entries/${id}`));
}

export function moveBankBalance(payload: MoveBalancePayload) {
  return request<{ success: true; data: unknown }>(() =>
    api.post("/bank/transfers", payload),
  );
}

/** Undo a move. `transferId` is the shared source.refId of the two entries. */
export function undoBankTransfer(transferId: string) {
  return request<{ success: true }>(() => api.delete(`/bank/transfers/${transferId}`));
}
