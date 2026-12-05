"use client";

import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";

import ProtectedRoute from "@/components/authentication/ProtectedRoute";
import { PageContainer } from "@/components/ui/PageHeader";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import ConfirmationModal from "@/components/ui/ConfirmationModal";
import { ErrorState, LoadingState } from "@/components/ui/States";

import BankMonthOpeningModal from "@/components/bank/BankMonthOpeningModal";
import BankEntriesTable from "@/components/bank/BankEntriesTable";
import BankEntryModal from "@/components/bank/BankEntryModal";
import BankMonthSummary, { BankSavingsCard } from "@/components/bank/BankMonthSummary";
import BankTopBar from "@/components/bank/BankTopBar";
import BankYearChart from "@/components/bank/BankYearChart";
import ExpectedReceiptModal from "@/components/bank/ExpectedReceiptModal";
import ExpectedReceiptsCard from "@/components/bank/ExpectedReceiptsCard";
import MoveBalanceModal from "@/components/bank/MoveBalanceModal";
import ReceiptModal from "@/components/bank/ReceiptModal";

import {
  useBankAccount,
  useBankMonth,
  useBankYear,
  useDeleteBankEntry,
  useDeleteExpected,
  useUndoTransfer,
} from "@/hooks/bank/useBank";

import type { BankEntry, ExpectedReceipt, ManualBankEntryKind } from "@/types/bank";

function currentUtcPeriod() {
  const now = new Date();
  return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
}

const shiftMonth = (year: number, month: number, delta: number) => {
  const index = year * 12 + (month - 1) + delta;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
};

const toKey = (year: number, month: number) =>
  `${year}-${String(month).padStart(2, "0")}`;

export default function BankPage() {
  const [period, setPeriod] = useState(currentUtcPeriod);
  const { year, month } = period;

  // Keep the selected month in the URL (?month=YYYY-MM) so it survives refresh.
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(
      new URLSearchParams(window.location.search).get("month") ?? "",
    );
    // Reading the URL after mount (not during render) avoids a server/client mismatch.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (match) setPeriod({ year: Number(match[1]), month: Number(match[2]) });
    setRestored(true);
  }, []);
  useEffect(() => {
    if (!restored) return;
    const url = new URL(window.location.href);
    url.searchParams.set("month", toKey(year, month));
    window.history.replaceState(window.history.state, "", url);
  }, [restored, year, month]);

  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [defaultKind, setDefaultKind] = useState<ManualBankEntryKind>("income");
  const [editingEntry, setEditingEntry] = useState<BankEntry | null>(null);
  const [deletingEntry, setDeletingEntry] = useState<BankEntry | null>(null);
  const [openingModalOpen, setOpeningModalOpen] = useState(false);
  const [expectedModalOpen, setExpectedModalOpen] = useState(false);
  const [editingExpected, setEditingExpected] = useState<ExpectedReceipt | null>(null);
  const [deletingExpected, setDeletingExpected] = useState<ExpectedReceipt | null>(null);
  const [receivingRow, setReceivingRow] = useState<ExpectedReceipt | null>(null);
  const [moveModalOpen, setMoveModalOpen] = useState(false);
  const [undoingTransferId, setUndoingTransferId] = useState<string | null>(null);
  const [yearOpen, setYearOpen] = useState(false);

  const account = useBankAccount(toKey(year, month));
  const monthReport = useBankMonth(year, month);
  const yearReport = useBankYear(year);
  const deleteEntry = useDeleteBankEntry();
  const deleteExpected = useDeleteExpected();
  const undoTransfer = useUndoTransfer();

  const openNewEntry = (kind: ManualBankEntryKind) => {
    setEditingEntry(null);
    setDefaultKind(kind);
    setEntryModalOpen(true);
  };

  const openEditEntry = (entry: BankEntry) => {
    setEditingEntry(entry);
    setEntryModalOpen(true);
  };

  const confirmDelete = async () => {
    if (!deletingEntry) return;
    try {
      await deleteEntry.mutateAsync(deletingEntry._id);
    } finally {
      setDeletingEntry(null);
    }
  };

  const openNewExpected = () => {
    setEditingExpected(null);
    setExpectedModalOpen(true);
  };

  const openEditExpected = (row: ExpectedReceipt) => {
    setEditingExpected(row);
    setExpectedModalOpen(true);
  };

  const confirmUndoTransfer = async () => {
    if (!undoingTransferId) return;
    try {
      await undoTransfer.mutateAsync(undoingTransferId);
    } finally {
      setUndoingTransferId(null);
    }
  };

  const confirmDeleteExpected = async () => {
    if (!deletingExpected) return;
    try {
      await deleteExpected.mutateAsync(deletingExpected._id);
    } finally {
      setDeletingExpected(null);
    }
  };

  const moveMonth = (delta: number) => setPeriod((p) => shiftMonth(p.year, p.month, delta));

  return (
    <ProtectedRoute allowedRoles={["admin"]}>
      <PageContainer className="space-y-4 pt-0 lg:pt-0">
        <BankTopBar
          accountName={account.data?.name}
          year={year}
          month={month}
          yearMonths={yearReport.data?.months ?? []}
          activeMonth={toKey(year, month)}
          onShiftMonth={moveMonth}
          onSelectMonth={(key) => {
            const [y, m] = key.split("-").map(Number);
            setPeriod({ year: y, month: m });
          }}
          onAddIncome={() => openNewEntry("income")}
          onAddPaymentOut={() => openNewEntry("expense")}
          onOpeningAmount={() => setOpeningModalOpen(true)}
          onMoveBalance={() => setMoveModalOpen(true)}
          moreDisabled={!monthReport.data}
        />

        {monthReport.isError ? (
          <ErrorState
            title="Could not load this month"
            description={monthReport.error instanceof Error ? monthReport.error.message : undefined}
          />
        ) : monthReport.isLoading ? (
          <LoadingState title="Loading month..." />
        ) : (
          <BankMonthSummary
            report={monthReport.data}
            loading={monthReport.isFetching}
            hideSavings
          />
        )}

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.75fr)_minmax(0,1fr)]">
          <Card className="overflow-hidden">
            <CardHeader
              title="Entries"
              description="Entries from invoices and payroll are managed from their source."
            />
            <CardContent className="p-0">
              {monthReport.isLoading ? (
                <LoadingState title="Loading entries..." />
              ) : (
                <BankEntriesTable
                  entries={monthReport.data?.entries ?? []}
                  onEdit={openEditEntry}
                  onDelete={setDeletingEntry}
                  onUndoTransfer={setUndoingTransferId}
                />
              )}
            </CardContent>
          </Card>

          <div className="space-y-4">
            {monthReport.data && (
              <ExpectedReceiptsCard
                monthKey={monthReport.data.key}
                rows={monthReport.data.expected}
                totals={monthReport.data.expectedTotals}
                onAdd={openNewExpected}
                onEdit={openEditExpected}
                onDelete={setDeletingExpected}
                onReceive={setReceivingRow}
              />
            )}
            {monthReport.data && <BankSavingsCard report={monthReport.data} />}
          </div>
        </div>

        <Card>
          <button
            type="button"
            onClick={() => setYearOpen((open) => !open)}
            aria-expanded={yearOpen}
            className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left sm:px-5"
          >
            <span>
              <span className="block text-sm font-semibold text-slate-900">{year} overview</span>
              <span className="block text-xs text-slate-500">
                Money in and out per month. Select a month to open it.
              </span>
            </span>
            <ChevronDown
              className={`size-4 shrink-0 text-slate-400 transition-transform ${
                yearOpen ? "rotate-180" : ""
              }`}
            />
          </button>
          {yearOpen && (
            <CardContent>
              {yearReport.isLoading ? (
                <LoadingState title="Loading year..." />
              ) : yearReport.isError ? (
                <ErrorState title="Could not load the year" />
              ) : (
                <BankYearChart
                  months={yearReport.data?.months ?? []}
                  activeMonth={toKey(year, month)}
                  onSelect={(key) => {
                    const [y, m] = key.split("-").map(Number);
                    setPeriod({ year: y, month: m });
                  }}
                />
              )}
            </CardContent>
          )}
        </Card>
      </PageContainer>

      <BankEntryModal
        open={entryModalOpen}
        onClose={() => setEntryModalOpen(false)}
        entry={editingEntry}
        defaultKind={defaultKind}
        month={toKey(year, month)}
      />

      {monthReport.data && (
        <BankMonthOpeningModal
          open={openingModalOpen}
          onClose={() => setOpeningModalOpen(false)}
          year={year}
          month={month}
          current={monthReport.data.opening}
        />
      )}

      <ExpectedReceiptModal
        open={expectedModalOpen}
        onClose={() => setExpectedModalOpen(false)}
        year={year}
        month={month}
        row={editingExpected}
      />

      <ReceiptModal
        open={Boolean(receivingRow)}
        onClose={() => setReceivingRow(null)}
        row={receivingRow}
      />

      <ConfirmationModal
        open={Boolean(deletingExpected)}
        title="Delete this expected amount?"
        description="It is removed from this month's list. The change is kept in the audit log."
        confirmText="Delete"
        isLoading={deleteExpected.isPending}
        onConfirm={confirmDeleteExpected}
        onCancel={() => setDeletingExpected(null)}
      />

      <ConfirmationModal
        open={Boolean(deletingEntry)}
        title="Delete this entry?"
        description="The entry is removed from every balance and report. The change is kept in the audit log."
        confirmText="Delete entry"
        isLoading={deleteEntry.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setDeletingEntry(null)}
      />

      {monthReport.data && (
        <MoveBalanceModal
          open={moveModalOpen}
          onClose={() => setMoveModalOpen(false)}
          month={toKey(year, month)}
          balance={monthReport.data.closing}
        />
      )}

      <ConfirmationModal
        open={Boolean(undoingTransferId)}
        title="Undo this balance move?"
        description="Both sides of the move are removed. This is blocked if the month that received the money has already spent it. The change is kept in the audit log."
        confirmText="Undo move"
        isLoading={undoTransfer.isPending}
        onConfirm={confirmUndoTransfer}
        onCancel={() => setUndoingTransferId(null)}
      />
    </ProtectedRoute>
  );
}
