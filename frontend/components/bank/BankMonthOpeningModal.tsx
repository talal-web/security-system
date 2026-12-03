"use client";

import { useState, type FormEvent } from "react";

import Modal from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";
import { formatMonthKey } from "@/components/bank/format";
import { useSetMonthOpening } from "@/hooks/bank/useBank";

interface BankMonthOpeningModalProps {
  open: boolean;
  onClose: () => void;
  year: number;
  month: number;
  /** The month's current opening amount (0 when none was entered). */
  current: number;
}

const inputClass =
  "mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20";

export default function BankMonthOpeningModal({
  open,
  onClose,
  year,
  month,
  current,
}: BankMonthOpeningModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Opening amount - ${formatMonthKey(year, month)}`}
    >
      {/* Mounted only while open, so each open starts from the current value. */}
      <OpeningForm year={year} month={month} current={current} onClose={onClose} />
    </Modal>
  );
}

function OpeningForm({
  year,
  month,
  current,
  onClose,
}: Omit<BankMonthOpeningModalProps, "open">) {
  const [amount, setAmount] = useState(String(current));
  const [error, setError] = useState<string | null>(null);
  const setOpening = useSetMonthOpening();

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const parsed = Number(amount);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setError("Opening amount must be zero or more.");
      return;
    }

    try {
      await setOpening.mutateAsync({ year, month, openingBalance: parsed });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <label className="block">
        <span className="block text-xs font-medium text-slate-600">
          Money in the bank at the start of this month
        </span>
        <input
          className={inputClass}
          type="number"
          min="0"
          step="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          required
        />
        <span className="mt-1 block text-xs text-slate-500">
          Each month stands alone. It starts at 0 unless you enter an amount here;
          nothing is carried over from the previous month. If spending already
          recorded this month would no longer be covered, the change is rejected.
        </span>
      </label>

      {error && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="secondary" onClick={onClose} disabled={setOpening.isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={setOpening.isPending}>
          {setOpening.isPending ? "Saving..." : "Save opening amount"}
        </Button>
      </div>
    </form>
  );
}
