"use client";

import { Card } from "@/components/ui/Card";
import { formatMoney, formatMonthKey } from "@/components/bank/format";
import type { BankMonthReport } from "@/types/bank";

interface BankMonthSummaryProps {
  report: BankMonthReport | undefined;
  loading?: boolean;
  /** Leave the savings panel out, when the page shows it elsewhere. */
  hideSavings?: boolean;
}

type OutflowKey = keyof BankMonthReport["totals"]["outflows"];

const OUTFLOWS: { key: OutflowKey; label: string; bar: string }[] = [
  { key: "salary", label: "Salaries (cash)", bar: "bg-blue-600" },
  { key: "advance", label: "Advances", bar: "bg-amber-500" },
  { key: "expense", label: "Expenses", bar: "bg-red-500" },
  { key: "rent", label: "Rent", bar: "bg-violet-500" },
];

const round2 = (value: number) => Math.round(value * 100) / 100;
const share = (part: number, whole: number) =>
  whole > 0 ? Math.min(100, Math.max(0, (part / whole) * 100)) : 0;

export default function BankMonthSummary({
  report,
  loading,
  hideSavings = false,
}: BankMonthSummaryProps) {
  const totals = report?.totals;
  const money = (value: number | undefined) =>
    value === undefined ? "-" : formatMoney(value);

  const net = totals?.net ?? 0;
  const surplus = net >= 0;

  // Closing also reflects savings and balance moved between months. Show them
  // as one extra term, only when there is something to show, so the sum adds up.
  const otherMoves = totals
    ? round2(
        totals.savingsWithdrawn +
          totals.movedIn -
          totals.savingsDeposited -
          totals.movedOut,
      )
    : 0;
  const otherParts = totals
    ? [
        totals.movedIn > 0 && `moved in ${formatMoney(totals.movedIn)}`,
        totals.movedOut > 0 && `moved out ${formatMoney(totals.movedOut)}`,
        totals.savingsDeposited > 0 && `to savings ${formatMoney(totals.savingsDeposited)}`,
        totals.savingsWithdrawn > 0 && `from savings ${formatMoney(totals.savingsWithdrawn)}`,
      ].filter(Boolean)
    : [];

  const out = totals?.totalOutflows ?? 0;
  const income = totals?.income ?? 0;
  const outShare = share(out, income);

  const spending = totals
    ? OUTFLOWS.map((item) => ({ ...item, value: totals.outflows[item.key] })).sort(
        (a, b) => b.value - a.value,
      )
    : [];

  return (
    <Card className={`overflow-hidden transition-opacity ${loading ? "opacity-60" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-3.5 sm:px-5">
        <h2 className="text-sm font-semibold text-slate-900">
          {report ? `${formatMonthKey(report.year, report.month)} at a glance` : "Month at a glance"}
        </h2>
        {totals && (
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold tabular-nums ${
              surplus ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"
            }`}
          >
            {surplus ? "+" : "−"}
            {formatMoney(Math.abs(net))} {surplus ? "surplus" : "shortfall"} this month
          </span>
        )}
      </div>

      {/* Opening + money in - money out (+/- savings and moves) = closing */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-4 px-4 py-5 sm:px-5">
        <Term label="Opening" value={money(report?.opening)} hint="Start of month" />
        <Op>+</Op>
        <Term
          label="Money in"
          value={money(totals?.income)}
          tone="text-emerald-700"
          hint={
            totals && totals.unplannedIncome > 0
              ? `${formatMoney(totals.unplannedIncome)} not on expected list`
              : "Income received"
          }
        />
        <Op>−</Op>
        <Term
          label="Money out"
          value={money(totals?.totalOutflows)}
          tone="text-red-700"
          hint="Rent, expenses, advances, salaries"
        />
        {otherMoves !== 0 && (
          <>
            <Op>{otherMoves > 0 ? "+" : "−"}</Op>
            <Term
              label="Savings & moved balance"
              value={formatMoney(Math.abs(otherMoves))}
              tone={otherMoves > 0 ? "text-emerald-700" : "text-slate-900"}
              hint={otherParts.join(" · ")}
            />
          </>
        )}
        <Op>=</Op>
        <div className="min-w-40 flex-1 rounded-xl bg-slate-100 px-4 py-2.5 basis-full sm:basis-auto">
          <p className="text-xs text-slate-500">Closing balance</p>
          <p className="text-2xl font-bold tracking-tight text-slate-900 tabular-nums">
            {money(report?.closing)}
          </p>
          <p className="text-[11px] text-slate-500">Carried into next month</p>
        </div>
      </div>

      {totals && income > 0 && (
        <div className="px-4 pb-5 sm:px-5">
          <div className="mb-1.5 flex justify-between text-xs text-slate-500">
            <span>Money in vs. money out</span>
            <span className="tabular-nums">
              {out > income ? "Spent more than came in" : `${Math.round(outShare)}% of income spent`}
            </span>
          </div>
          <div
            className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-slate-200"
            role="img"
            aria-label={`${Math.round(outShare)}% of money in was spent`}
          >
            <div className="h-full bg-red-300" style={{ width: `${outShare}%` }} />
            <div className="h-full bg-emerald-500" style={{ width: `${100 - outShare}%` }} />
          </div>
        </div>
      )}

      <div
        className={`grid border-t border-slate-100 ${hideSavings ? "" : "lg:grid-cols-[1.6fr_1fr]"}`}
      >
        <div className="px-4 py-4 sm:px-5">
          <h3 className="mb-2 flex items-baseline justify-between text-sm font-semibold text-slate-900">
            Where the money went
            <span className="text-xs font-normal text-slate-500">Share of money out</span>
          </h3>

          {!totals && <p className="py-2 text-sm text-slate-500">No data yet.</p>}

          {spending.map((item) => (
            <div
              key={item.key}
              className={`grid grid-cols-[6.5rem_1fr_auto_2.5rem] items-center gap-3 py-1.5 text-sm ${
                item.value === 0 ? "opacity-45" : ""
              }`}
            >
              <span className="text-slate-700">{item.label}</span>
              <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full ${item.bar}`}
                  style={{ width: `${share(item.value, out)}%` }}
                />
              </div>
              <span className="font-medium text-slate-900 tabular-nums">
                {formatMoney(item.value)}
              </span>
              <span className="text-right text-xs text-slate-500 tabular-nums">
                {item.value > 0 && out > 0 ? `${Math.round(share(item.value, out))}%` : "–"}
              </span>
            </div>
          ))}

          {totals && (
            <div className="mt-2 flex justify-between border-t border-slate-100 pt-2.5 text-sm font-semibold text-slate-900">
              <span>Total money out</span>
              <span className="tabular-nums">{formatMoney(out)}</span>
            </div>
          )}
        </div>

        {!hideSavings && (
          <div className="border-t border-slate-100 lg:border-l lg:border-t-0">
            <SavingsBody report={report} />
          </div>
        )}
      </div>
    </Card>
  );
}

function SavingsBody({ report }: { report: BankMonthReport | undefined }) {
  const totals = report?.totals;
  const money = (value: number | undefined) =>
    value === undefined ? "-" : formatMoney(value);

  return (
    <div className="px-4 py-4 sm:px-5">
      <h3 className="mb-2 flex items-baseline justify-between text-sm font-semibold text-slate-900">
        Savings
        <span className="text-xs font-normal text-slate-500">This month</span>
      </h3>
      <dl className="text-sm">
        <div className="flex justify-between py-1.5">
          <dt className="text-slate-500">Moved to savings</dt>
          <dd className="font-medium text-slate-900 tabular-nums">
            {money(totals?.savingsDeposited)}
          </dd>
        </div>
        <div className="flex justify-between py-1.5">
          <dt className="text-slate-500">Taken from savings</dt>
          <dd className="font-medium text-slate-900 tabular-nums">
            {money(totals?.savingsWithdrawn)}
          </dd>
        </div>
      </dl>
      <div className="mt-2 flex items-baseline justify-between rounded-xl bg-violet-50 px-3.5 py-2.5">
        <span className="text-sm text-slate-700">Saved this month</span>
        <span className="text-xl font-bold text-violet-700 tabular-nums">
          {money(report?.savingsBalance)}
        </span>
      </div>
      {totals && totals.savingsDeposited === 0 && totals.savingsWithdrawn === 0 && (
        <p className="mt-2 text-xs text-slate-500">
          Nothing moved to or from savings this month.
        </p>
      )}
    </div>
  );
}

/** Savings on their own card, for pages that place it beside the summary. */
export function BankSavingsCard({ report }: { report: BankMonthReport | undefined }) {
  return (
    <Card>
      <SavingsBody report={report} />
    </Card>
  );
}

function Term({
  label,
  value,
  hint,
  tone = "text-slate-900",
}: {
  label: string;
  value: string;
  hint?: string;
  tone?: string;
}) {
  return (
    <div className="min-w-32 flex-1">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`text-xl font-bold tracking-tight tabular-nums ${tone}`}>{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-slate-500">{hint}</p>}
    </div>
  );
}

function Op({ children }: { children: React.ReactNode }) {
  return (
    <span className="hidden text-xl font-light text-slate-400 sm:block" aria-hidden>
      {children}
    </span>
  );
}
