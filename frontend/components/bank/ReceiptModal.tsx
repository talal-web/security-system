"use client";

import { useState, type FormEvent } from "react";

import Modal from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { formatMoney } from "@/components/bank/format";
import { useAddReceipt } from "@/hooks/bank/useBank";
import type { ExpectedReceipt } from "@/types/bank";

interface ReceiptModalProps {
  open: boolean;
  onClose: () => void;
  row: ExpectedReceipt | null;
}

const inputClass =
  "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20";
const labelClass = "block text-xs font-medium text-slate-600";

const todayIso = () => new Date().toISOString().slice(0, 10);

export default function ReceiptModal({ open, onClose, row }: ReceiptModalProps) {
  return (
    <Modal open={open} onClose={onClose} title="Record money received">
      {row && <ReceiptForm key={row._id} row={row} onClose={onClose} />}
    </Modal>
  );
}

function ReceiptForm({
  row,
  onClose,
}: {
  row: ExpectedReceipt;
  onClose: () => void;
}) {
  const [amount, setAmount] = useState(row.remaining > 0 ? String(row.remaining) : "");
  const [receivedDate, setReceivedDate] = useState(todayIso());
  // Defaults to the row's month. Change it for a late payment.
  const [bankMonth, setBankMonth] = useState(row.month);
  const [error, setError] = useState<string | null>(null);

  const addReceipt = useAddReceipt();

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(bankMonth)) {
      setError("Choose which month's bank this goes into.");
      return;
    }

    try {
      await addReceipt.mutateAsync({
        id: row._id,
        payload: { amount: parsed, receivedDate, month: bankMonth },
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  };

  const parsedAmount = Number(amount);
  const surplus =
    Number.isFinite(parsedAmount) && parsedAmount > row.remaining
      ? parsedAmount - row.remaining
      : 0;

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
        <p className="font-medium text-slate-900">{row.title}</p>
        <p className="text-slate-600">
          Expected {formatMoney(row.amount)} - received {formatMoney(row.received)} -
          remaining {formatMoney(row.remaining)}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={labelClass}>Amount received</span>
          <input
            className={inputClass}
            type="number"
            inputMode="decimal"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </label>

        <label className="block">
          <span className={labelClass}>Date received</span>
          <input
            className={inputClass}
            type="date"
            value={receivedDate}
            onChange={(e) => setReceivedDate(e.target.value)}
            required
          />
        </label>
      </div>

      <label className="block">
        <span className={labelClass}>Add this money to which month&apos;s bank?</span>
        <input
          className={inputClass}
          type="month"
          value={bankMonth}
          onChange={(e) => setBankMonth(e.target.value)}
          required
        />
        <span className="mt-1 block text-xs text-slate-500">
          Defaults to the month of this expected amount. For a late payment, choose the
          month the money actually came in. The expected amount is marked received either way.
        </span>
      </label>

      {surplus > 0 && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          This is {formatMoney(surplus)} more than expected. It will be shown as surplus.
        </p>
      )}

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onClose} disabled={addReceipt.isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={addReceipt.isPending}>
          {addReceipt.isPending ? "Saving..." : "Record received"}
        </Button>
      </div>
    </form>
  );
}
