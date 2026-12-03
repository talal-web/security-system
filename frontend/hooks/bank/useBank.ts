import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import {
  addExpectedReceipt,
  createBankEntry,
  createExpectedReceipt,
  deleteBankEntry,
  deleteExpectedReceipt,
  getBankAccount,
  getBankMonth,
  getBankYear,
  moveBankBalance,
  setBankMonthOpening,
  undoBankTransfer,
  updateBankEntry,
  updateExpectedReceipt,
} from "@/services/bank.service";

import type {
  AddReceiptPayload,
  CreateBankEntryPayload,
  CreateExpectedPayload,
  MoveBalancePayload,
  UpdateBankEntryPayload,
  UpdateExpectedPayload,
} from "@/types/bank";

// ============================================================
// Query Keys
// ============================================================

export const bankKeys = {
  all: ["bank"] as const,
  account: (month?: string) => [...bankKeys.all, "account", month] as const,
  month: (year: number, month: number) =>
    [...bankKeys.all, "month", year, month] as const,
  year: (year: number) => [...bankKeys.all, "year", year] as const,
};

// ============================================================
// Queries
// ============================================================

export function useBankAccount(month?: string) {
  return useQuery({
    queryKey: bankKeys.account(month),
    queryFn: async () => (await getBankAccount(month)).data,
  });
}

export function useBankMonth(year: number, month: number) {
  return useQuery({
    queryKey: bankKeys.month(year, month),
    queryFn: async () => (await getBankMonth(year, month)).data,
  });
}

export function useBankYear(year: number) {
  return useQuery({
    queryKey: bankKeys.year(year),
    queryFn: async () => (await getBankYear(year)).data,
  });
}

// ============================================================
// Mutations
// ============================================================

// Any change to an entry, opening amount or expected row changes the reports,
// so all bank queries are refreshed together.
function useInvalidateBank() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: bankKeys.all });
}

export function useCreateBankEntry() {
  const invalidate = useInvalidateBank();

  return useMutation({
    mutationFn: (payload: CreateBankEntryPayload) => createBankEntry(payload),
    onSuccess: invalidate,
  });
}

export function useUpdateBankEntry() {
  const invalidate = useInvalidateBank();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateBankEntryPayload }) =>
      updateBankEntry(id, payload),
    onSuccess: invalidate,
  });
}

export function useDeleteBankEntry() {
  const invalidate = useInvalidateBank();

  return useMutation({
    mutationFn: (id: string) => deleteBankEntry(id),
    onSuccess: invalidate,
  });
}

export function useMoveBalance() {
  const invalidate = useInvalidateBank();

  return useMutation({
    mutationFn: (payload: MoveBalancePayload) => moveBankBalance(payload),
    onSuccess: invalidate,
  });
}

export function useUndoTransfer() {
  const invalidate = useInvalidateBank();

  return useMutation({
    mutationFn: (transferId: string) => undoBankTransfer(transferId),
    onSuccess: invalidate,
  });
}

export function useSetMonthOpening() {
  const invalidate = useInvalidateBank();

  return useMutation({
    mutationFn: ({
      year,
      month,
      openingBalance,
    }: {
      year: number;
      month: number;
      openingBalance: number;
    }) => setBankMonthOpening(year, month, openingBalance),
    onSuccess: invalidate,
  });
}

export function useCreateExpected() {
  const invalidate = useInvalidateBank();

  return useMutation({
    mutationFn: (payload: CreateExpectedPayload) => createExpectedReceipt(payload),
    onSuccess: invalidate,
  });
}

export function useUpdateExpected() {
  const invalidate = useInvalidateBank();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateExpectedPayload }) =>
      updateExpectedReceipt(id, payload),
    onSuccess: invalidate,
  });
}

export function useDeleteExpected() {
  const invalidate = useInvalidateBank();

  return useMutation({
    mutationFn: (id: string) => deleteExpectedReceipt(id),
    onSuccess: invalidate,
  });
}

export function useAddReceipt() {
  const invalidate = useInvalidateBank();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: AddReceiptPayload }) =>
      addExpectedReceipt(id, payload),
    onSuccess: invalidate,
  });
}
