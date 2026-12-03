"use client";

import { useEffect, useState } from "react";
import { ArrowLeftRight, ChevronLeft, ChevronRight, Landmark, Settings2 } from "lucide-react";

import ProtectedRoute from "@/components/authentication/ProtectedRoute";
import { PageContainer, PageHeader } from "@/components/ui/PageHeader";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import ConfirmationModal from "@/components/ui/ConfirmationModal";
import { ErrorState, LoadingState } from "@/components/ui/States";

import BankMonthOpeningModal from "@/components/bank/BankMonthOpeningModal";
import BankEntriesTable from "@/components/bank/BankEntriesTable";
import BankEntryModal from "@/components/bank/BankEntryModal";
import BankMonthSummary from "@/components/bank/BankMonthSummary";
import BankYearChart from "@/components/bank/BankYearChart";
import ExpectedReceiptModal from "@/components/bank/ExpectedReceiptModal";
import ExpectedReceiptsCard from "@/components/bank/ExpectedReceiptsCard";
import MoveBalanceModal from "@/components/bank/MoveBalanceModal";
import ReceiptModal from "@/components/bank/ReceiptModal";
import { formatMonthKey } from "@/components/bank/format";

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
      <PageContainer>
        <PageHeader
          title="Bank & cash flow"
          description="Record money received and money paid out for each month."
          icon={Landmark}
          actions={
            <>
              <Button variant="secondary" onClick={() => setOpeningModalOpen(true)} disabled={!monthReport.data}>
                <Settings2 />
                Opening amount
              </Button>
              <Button variant="secondary" onClick={() => setMoveModalOpen(true)} disabled={!monthReport.data}>
                <ArrowLeftRight />
                Move balance
              </Button>
              <Button variant="secondary" onClick={() => openNewEntry("expense")}>
                Add payment out
              </Button>
              <Button onClick={() => openNewEntry("income")}>Add income</Button>
            </>
          }
        />

        {account.data && (
          <Card>
            <CardContent className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                  {account.data.name}
                </p>
                <p className="text-2xl font-semibold tracking-tight text-slate-900">
                  {account.data.currentBalance.toLocaleString("en-US", {
                    minimumFractionDigits: 2,
                    maximumFractionDigits: 2,
                  })}
                </p>
              </div>
              <p className="text-sm text-slate-500">
                Bank balance for {formatMonthKey(year, month)}
              </p>
            </CardContent>
          </Card>
        )}

        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <Button
              variant="secondary"
              size="icon"
              onClick={() => moveMonth(-12)}
              aria-label="Previous year"
            >
              <ChevronLeft />
            </Button>
            <h2 className="text-lg font-semibold text-slate-900">
              {formatMonthKey(year, month)}
            </h2>
            <Button
              variant="secondary"
              size="icon"
              onClick={() => moveMonth(12)}
              aria-label="Next year"
            >
              <ChevronRight />
            </Button>
          </div>
          <div
            role="group"
            aria-label="Select month"
            className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-12"
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
              const active = m === month;
              return (
                <button
                  key={m}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setPeriod({ year, month: m })}
                  className={`rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "border-slate-900 bg-slate-900 text-white"
                      : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  {new Date(Date.UTC(2000, m - 1, 1)).toLocaleString("en-US", {
                    month: "short",
                    timeZone: "UTC",
                  })}
                </button>
              );
            })}
          </div>
        </div>

        {monthReport.isError ? (
          <ErrorState
            title="Could not load this month"
            description={monthReport.error instanceof Error ? monthReport.error.message : undefined}
          />
        ) : monthReport.isLoading ? (
          <LoadingState title="Loading month..." />
        ) : (
          <BankMonthSummary report={monthReport.data} loading={monthReport.isFetching} />
        )}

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

        <Card>
          <CardHeader title="Entries" description="Edit or remove manual entries. Entries from invoices and payroll are managed from their source." />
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

        <Card>
          <CardHeader
            title={`${year} at a glance`}
            description="Money in and out per month. Select a month to open it."
          />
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
