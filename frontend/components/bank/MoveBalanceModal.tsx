"use client";

import { useState, type FormEvent } from "react";

import Modal from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { formatMoney } from "@/components/bank/format";
import { useMoveBalance } from "@/hooks/bank/useBank";

interface MoveBalanceModalProps {
  open: boolean;
  onClose: () => void;
  /** The month being viewed (YYYY-MM). It is the default "from" month. */
  month: string;
  /** Balance of the viewed month, shown while "from" is that month. */
  balance: number;
}

const inputClass =
  "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20";
const labelClass = "block text-xs font-medium text-slate-600";

const todayIso = () => new Date().toISOString().slice(0, 10);

const nextMonth =(key: string) => {
  const [year, month] = key.split("-").map(Number);
  const index = year * 12 + month; // month is 1-based, so this is the next month's 0-based index
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
};

export default function MoveBalanceModal(props: MoveBalanceModalProps) {
  return (
    <Modal open={props.open} onClose={props.onClose} title="Move balance to another month">
      {/* Mounted only while open, so each open starts fresh. */}
      <MoveBalanceForm {...props} />
    </Modal>
  );
}

function MoveBalanceForm({ onClose, month, balance }: MoveBalanceModalProps) {
  const [fromMonth, setFromMonth] = useState(month);
  const [toMonth, setToMonth] = useState(nextMonth(month));
  const [amount, setAmount] = useState("");
  const [moveDate, setMoveDate] = useState(todayIso());
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const moveBalance = useMoveBalance();

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    if (!fromMonth || !toMonth || fromMonth === toMonth) {
      setError("Choose two different months.");
      return;
    }

    try {
      await moveBalance.mutateAsync({
        fromMonth,
        toMonth,
        amount: parsed,
        moveDate,
        note: note.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className={labelClass}>Move from</span>
          <input
            className={inputClass}
            type="month"
            value={fromMonth}
            onChange={(e) => setFromMonth(e.target.value)}
            required
          />
          {fromMonth === month && (
            <span className="mt-1 block text-xs text-slate-500">
              Balance now: {formatMoney(balance)}
            </span>
          )}
        </label>

        <label className="block">
          <span className={labelClass}>Move to</span>
          <input
            className={inputClass}
            type="month"
            value={toMonth}
            onChange={(e) => setToMonth(e.target.value)}
            required
          />
        </label>
      </div>

      <label className="block">
        <span className={labelClass}>Amount</span>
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
        <span className="mt-1 block text-xs text-slate-500">
          This leftover money leaves the first month and is added to the second. It
          cannot be more than the first month has left.
        </span>
      </label>

      <label className="block">
        <span className={labelClass}>Date of move</span>
        <input
          className={inputClass}
          type="date"
          value={moveDate}
          onChange={(e) => setMoveDate(e.target.value)}
          required
        />
        <span className="mt-1 block text-xs text-slate-500">
          The day the money actually moved. Both entries show this date.
        </span>
      </label>

      <label className="block">
        <span className={labelClass}>Note (optional)</span>
        <textarea
          className={inputClass}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          maxLength={400}
        />
      </label>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onClose} disabled={moveBalance.isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={moveBalance.isPending}>
          {moveBalance.isPending ? "Moving..." : "Move balance"}
        </Button>
      </div>
    </form>
  );
}
