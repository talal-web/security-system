"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Landmark,
  MoreHorizontal,
  Settings2,
} from "lucide-react";

import { Button } from "@/components/ui/Button";
import { formatMonthKey } from "@/components/bank/format";
import type { BankYearMonth } from "@/types/bank";

interface BankTopBarProps {
  accountName?: string;
  year: number;
  month: number;
  yearMonths: BankYearMonth[];
  /** Month, as YYYY-MM, the page is showing. */
  activeMonth: string;
  onShiftMonth: (delta: number) => void;
  onSelectMonth: (key: string) => void;
  onAddIncome: () => void;
  onAddPaymentOut: () => void;
  onOpeningAmount: () => void;
  onMoveBalance: () => void;
  /** Rare actions need the month's data, so they wait for it. */
  moreDisabled?: boolean;
}

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const shortName = (key: string) => MONTH_NAMES[Number(key.slice(5, 7)) - 1];

// 510 -> "+510", 4200 -> "+4.2k", -1500 -> "−1.5k"
function compactNet(value: number) {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  const abs = Math.abs(value);
  const text = abs >= 1000 ? `${(abs / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(Math.round(abs));
  return `${sign}${text}`;
}

/**
 * Sticky bar at the top of the page: title, month switcher, the two daily
 * actions, a menu for the rare ones, and a strip of the year's months.
 * It sits under the app's own sticky top bar (h-16).
 */
export default function BankTopBar({
  accountName,
  year,
  month,
  yearMonths,
  activeMonth,
  onShiftMonth,
  onSelectMonth,
  onAddIncome,
  onAddPaymentOut,
  onOpeningAmount,
  onMoveBalance,
  moreDisabled,
}: BankTopBarProps) {
  return (
    <div className="sticky top-16 z-20 -mx-4 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="mr-auto flex min-w-0 items-center gap-3">
          <div className="hidden size-9 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white sm:flex">
            <Landmark className="size-4.5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-semibold leading-tight text-slate-900 sm:text-lg">
              Cash Flow
            </h1>
            <p className="truncate text-xs text-slate-500">
              {accountName ? `${accountName} · ` : ""}Money received and paid out, by month
            </p>
          </div>
        </div>

        <div className="flex items-center overflow-hidden rounded-lg border border-slate-200 bg-white">
          <button
            type="button"
            onClick={() => onShiftMonth(-1)}
            aria-label="Previous month"
            className="px-2.5 py-1.5 text-slate-500 hover:bg-slate-100"
          >
            <ChevronLeft className="size-4" />
          </button>
          <span className="min-w-32 px-2 text-center text-sm font-semibold text-slate-900">
            {formatMonthKey(year, month)}
          </span>
          <button
            type="button"
            onClick={() => onShiftMonth(1)}
            aria-label="Next month"
            className="px-2.5 py-1.5 text-slate-500 hover:bg-slate-100"
          >
            <ChevronRight className="size-4" />
          </button>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={onAddIncome}
            className="bg-emerald-600 text-white hover:bg-emerald-700"
          >
            + Add income
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={onAddPaymentOut}
            className="border-red-200 text-red-700 hover:bg-red-50"
          >
            − Payment out
          </Button>
          <MoreMenu
            disabled={moreDisabled}
            onOpeningAmount={onOpeningAmount}
            onMoveBalance={onMoveBalance}
          />
        </div>
      </div>

      <MonthStrip months={yearMonths} activeMonth={activeMonth} onSelect={onSelectMonth} />
    </div>
  );
}

function MonthStrip({
  months,
  activeMonth,
  onSelect,
}: {
  months: BankYearMonth[];
  activeMonth: string;
  onSelect: (key: string) => void;
}) {
  const activeRef = useRef<HTMLButtonElement>(null);

  // On a narrow screen the strip scrolls sideways, so keep the open month in view.
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [activeMonth]);

  if (months.length === 0) return null;

  return (
    <div
      role="group"
      aria-label="Select month"
      className="mt-2.5 flex gap-1.5 overflow-x-auto pb-0.5"
    >
      {months.map((m) => {
        const active = m.month === activeMonth;
        const idle = m.income === 0 && m.outflows === 0;
        const positive = m.net >= 0;

        return (
          <button
            key={m.month}
            ref={active ? activeRef : undefined}
            type="button"
            aria-pressed={active}
            onClick={() => onSelect(m.month)}
            title={`${m.month}: result ${m.net}, closing ${m.closing}`}
            className={`min-w-[4.5rem] flex-1 rounded-lg border px-2 py-1.5 text-center transition-colors ${
              active
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <span className={`block text-[11px] ${active ? "text-slate-300" : "text-slate-500"}`}>
              {shortName(m.month)}
            </span>
            <span className="block text-xs font-semibold tabular-nums">
              {idle ? "–" : compactNet(m.net)}
            </span>
            <span
              className={`mx-auto mt-1 block h-[3px] w-3/4 rounded-full ${
                idle ? "bg-slate-200" : positive ? "bg-emerald-500" : "bg-red-500"
              }`}
              aria-hidden
            />
          </button>
        );
      })}
    </div>
  );
}

function MoreMenu({
  disabled,
  onOpeningAmount,
  onMoveBalance,
}: {
  disabled?: boolean;
  onOpeningAmount: () => void;
  onMoveBalance: () => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const item =
    "flex w-full items-start gap-2.5 rounded-md px-2.5 py-2 text-left hover:bg-slate-100";

  return (
    <div ref={ref} className="relative">
      <Button
        size="sm"
        variant="secondary"
        onClick={() => setOpen((value) => !value)}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <MoreHorizontal />
        More
      </Button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-30 mt-1.5 w-60 rounded-xl border border-slate-200 bg-white p-1 shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              setOpen(false);
              onOpeningAmount();
            }}
          >
            <Settings2 className="mt-0.5 size-4 shrink-0 text-slate-500" />
            <span>
              <span className="block text-sm font-medium text-slate-900">Opening amount</span>
              <span className="block text-xs text-slate-500">Set where this month starts</span>
            </span>
          </button>
          <button
            type="button"
            role="menuitem"
            className={item}
            onClick={() => {
              setOpen(false);
              onMoveBalance();
            }}
          >
            <ArrowLeftRight className="mt-0.5 size-4 shrink-0 text-slate-500" />
            <span>
              <span className="block text-sm font-medium text-slate-900">Move balance</span>
              <span className="block text-xs text-slate-500">To or from another month</span>
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
