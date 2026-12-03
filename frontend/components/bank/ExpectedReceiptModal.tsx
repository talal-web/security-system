"use client";

import { useState, type FormEvent } from "react";

import Modal from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { formatMoney, formatMonthKey } from "@/components/bank/format";
import { useCreateExpected, useUpdateExpected } from "@/hooks/bank/useBank";
import type { ExpectedReceipt } from "@/types/bank";

interface ExpectedReceiptModalProps {
  open: boolean;
  onClose: () => void;
  year: number;
  month: number;
  /** Pass a row to edit it; omit to add a new one. */
  row?: ExpectedReceipt | null;
}

const inputClass =
  "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20";
const labelClass = "block text-xs font-medium text-slate-600";

export default function ExpectedReceiptModal({
  open,
  onClose,
  year,
  month,
  row,
}: ExpectedReceiptModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={row ? "Edit expected amount" : `Add expected amount - ${formatMonthKey(year, month)}`}
    >
      <ExpectedForm year={year} month={month} row={row} onClose={onClose} />
    </Modal>
  );
}

function ExpectedForm({
  year,
  month,
  row,
  onClose,
}: Omit<ExpectedReceiptModalProps, "open">) {
  const [title, setTitle] = useState(row?.title ?? "");
  const [amount, setAmount] = useState(row ? String(row.amount) : "");
  const [note, setNote] = useState(row?.note ?? "");
  const [error, setError] = useState<string | null>(null);

  const createExpected = useCreateExpected();
  const updateExpected = useUpdateExpected();
  const saving = createExpected.isPending || updateExpected.isPending;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Enter an expected amount greater than zero.");
      return;
    }
    if (row && parsedAmount < row.received) {
      setError(`Expected amount cannot be less than the ${formatMoney(row.received)} already received.`);
      return;
    }

    try {
      if (row) {
        await updateExpected.mutateAsync({
          id: row._id,
          payload: {
            title: title.trim(),
            amount: parsedAmount,
            note: note.trim(),
          },
        });
      } else {
        await createExpected.mutateAsync({
          month: `${year}-${String(month).padStart(2, "0")}`,
          title: title.trim(),
          amount: parsedAmount,
          note: note.trim(),
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <label className="block">
        <span className={labelClass}>Who or what is it from?</span>
        <input
          className={inputClass}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Client A"
          maxLength={200}
          required
        />
      </label>

      <label className="block">
        <span className={labelClass}>Amount you expect to receive</span>
        <input
          className={inputClass}
          type="number"
          inputMode="decimal"
          min="0.01"
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0.00"
          required
        />
        {row && row.received > 0 && (
          <span className="mt-1 block text-xs text-slate-500">
            {formatMoney(row.received)} already received, so the amount cannot go below that.
          </span>
        )}
      </label>

      <label className="block">
        <span className={labelClass}>Note</span>
        <textarea
          className={inputClass}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          maxLength={500}
        />
      </label>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : row ? "Save changes" : "Add expected amount"}
        </Button>
      </div>
    </form>
  );
}
