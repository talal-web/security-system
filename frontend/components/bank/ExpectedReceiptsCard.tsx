"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronRight, HandCoins, MoreHorizontal, Plus } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/States";
import { formatDay, formatMoney } from "@/components/bank/format";
import type {
  ExpectedReceipt,
  ExpectedReceiptStatus,
  ExpectedTotals,
} from "@/types/bank";

interface ExpectedReceiptsCardProps {
  monthKey: string;
  rows: ExpectedReceipt[];
  totals: ExpectedTotals | undefined;
  onAdd: () => void;
  onEdit: (row: ExpectedReceipt) => void;
  onDelete: (row: ExpectedReceipt) => void;
  onReceive: (row: ExpectedReceipt) => void;
}

const STATUS: Record<
  ExpectedReceiptStatus,
  { label: string; tone: "neutral" | "info" | "success" }
> = {
  pending: { label: "Not received", tone: "neutral" },
  partial: { label: "Partly", tone: "info" },
  received: { label: "Received", tone: "success" },
};

type Tab = "open" | "done" | "all";

const percent = (part: number, whole: number) =>
  whole > 0 ? Math.min(100, Math.max(0, (part / whole) * 100)) : 0;

// Still to collect first (largest remaining on top), finished rows last.
const byOutstanding = (a: ExpectedReceipt, b: ExpectedReceipt) => {
  const aDone = a.status === "received" ? 1 : 0;
  const bDone = b.status === "received" ? 1 : 0;
  if (aDone !== bDone) return aDone - bDone;
  return b.remaining - a.remaining;
};

export default function ExpectedReceiptsCard({
  monthKey,
  rows,
  totals,
  onAdd,
  onEdit,
  onDelete,
  onReceive,
}: ExpectedReceiptsCardProps) {
  const [tab, setTab] = useState<Tab>("open");
  // Rows whose payment list is open. Empty means all are collapsed.
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const toggle = (id: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const counts = useMemo(() => {
    const done = rows.filter((row) => row.status === "received").length;
    return { open: rows.length - done, done, all: rows.length };
  }, [rows]);

  const visible = useMemo(() => {
    const filtered = rows.filter((row) =>
      tab === "all" ? true : tab === "done" ? row.status === "received" : row.status !== "received",
    );
    return [...filtered].sort(byOutstanding);
  }, [rows, tab]);

  const TABS: { key: Tab; label: string }[] = [
    { key: "open", label: "Outstanding" },
    { key: "done", label: "Received" },
    { key: "all", label: "All" },
  ];

  return (
    <Card>
      <CardHeader
        icon={HandCoins}
        title="Money to receive this month"
        description="What you expect, what has come in, and what is still left."
        actions={
          <Button size="sm" onClick={onAdd}>
            <Plus />
            Add expected amount
          </Button>
        }
      />

      {totals && rows.length > 0 && <Hero totals={totals} count={rows.length} done={counts.done} />}

      <CardContent className="p-0">
        {rows.length === 0 ? (
          <EmptyState
            title="Nothing expected yet"
            description="Add the amounts you expect to receive this month, then record each payment as it arrives."
          />
        ) : (
          <>
            <div
              role="group"
              aria-label="Filter expected amounts"
              className="flex flex-wrap items-center gap-1 border-b border-slate-100 px-4 py-2.5 sm:px-5"
            >
              {TABS.map((item) => {
                const active = tab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTab(item.key)}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      active
                        ? "bg-slate-900 text-white"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {item.label}
                    <span className="ml-1 opacity-70">{counts[item.key]}</span>
                  </button>
                );
              })}
              <span className="ml-auto text-xs text-slate-500">Largest remaining first</span>
            </div>

            {visible.length === 0 ? (
              <EmptyState
                title={tab === "open" ? "Nothing left to receive" : "Nothing here yet"}
                description={
                  tab === "open"
                    ? "Every expected amount has been received."
                    : "Choose All to see every expected amount."
                }
              />
            ) : (
              <ul>
                {visible.map((row) => (
                  <Item
                    key={row._id}
                    row={row}
                    monthKey={monthKey}
                    open={expanded.has(row._id)}
                    onToggle={() => toggle(row._id)}
                    onReceive={onReceive}
                    onEdit={onEdit}
                    onDelete={onDelete}
                  />
                ))}
              </ul>
            )}

            <p className="px-4 py-2.5 text-xs text-slate-500 sm:px-5">
              Unreceived money stays in this month.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Hero({
  totals,
  count,
  done,
}: {
  totals: ExpectedTotals;
  count: number;
  done: number;
}) {
  const received = Math.min(totals.received, totals.expected);
  const pct = percent(received, totals.expected);
  const allIn = totals.remaining <= 0;

  return (
    <div className="border-b border-slate-100 px-4 py-4 sm:px-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p>
          <span
            className={`text-2xl font-bold tracking-tight tabular-nums ${
              allIn ? "text-emerald-700" : "text-slate-900"
            }`}
          >
            {allIn ? "All received" : formatMoney(totals.remaining)}
          </span>
          {!allIn && <span className="ml-2 text-sm text-slate-500">still to receive</span>}
        </p>
        <p className="text-sm text-slate-500">
          of {formatMoney(totals.expected)} expected ·{" "}
          <span className="font-semibold text-slate-900">{Math.round(pct)}%</span> in
        </p>
      </div>

      <div
        className="mt-2.5 h-2.5 overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        aria-label="Share of expected money received"
      >
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
      </div>

      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
        <span>
          <span className="mr-1.5 inline-block size-2 rounded-full bg-emerald-500" />
          Received{" "}
          <b className="font-semibold text-slate-900 tabular-nums">
            {formatMoney(totals.received)}
          </b>
        </span>
        <span>
          <span className="mr-1.5 inline-block size-2 rounded-full bg-slate-200" />
          Outstanding{" "}
          <b className="font-semibold text-slate-900 tabular-nums">
            {formatMoney(Math.max(totals.remaining, 0))}
          </b>
        </span>
        {totals.surplus > 0 && (
          <span className="text-violet-700">
            +{formatMoney(totals.surplus)} over what was expected
          </span>
        )}
        <span>
          {count} {count === 1 ? "item" : "items"} · {done} complete
        </span>
      </div>
    </div>
  );
}

function Item({
  row,
  monthKey,
  open,
  onToggle,
  onReceive,
  onEdit,
  onDelete,
}: {
  row: ExpectedReceipt;
  monthKey: string;
  open: boolean;
  onToggle: () => void;
  onReceive: (row: ExpectedReceipt) => void;
  onEdit: (row: ExpectedReceipt) => void;
  onDelete: (row: ExpectedReceipt) => void;
}) {
  const status = STATUS[row.status];
  const done = row.status === "received";
  const over = row.surplus > 0;
  const pct = percent(row.received, row.amount);
  const barTone = over ? "bg-violet-500" : done ? "bg-emerald-500" : "bg-blue-500";
  const payments = row.receipts.length;

  return (
    <li className="@container border-b border-slate-100">
      <div className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-3 hover:bg-slate-50/70 @lg:grid-cols-[1fr_9.5rem_auto] sm:px-5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className={`font-semibold ${done ? "text-slate-500" : "text-slate-900"}`}>
              {row.title}
            </p>
            <Badge tone={status.tone}>{done && "✓ "}{status.label}</Badge>
          </div>
          {row.note && <p className="mt-0.5 text-xs text-slate-500">{row.note}</p>}
        </div>

        <div className="order-3 col-span-2 @lg:order-none @lg:col-span-1">
          <div className="mb-1 flex justify-between text-xs tabular-nums">
            <span className={row.received > 0 ? "text-emerald-700" : "text-slate-500"}>
              {formatMoney(row.received)}
            </span>
            <span
              className={
                over ? "text-violet-700" : done ? "text-slate-500" : "text-amber-700"
              }
            >
              {over
                ? `+${formatMoney(row.surplus)} over`
                : done
                  ? "complete"
                  : `${formatMoney(row.remaining)} left`}
            </span>
          </div>
          <div
            className="h-1.5 overflow-hidden rounded-full bg-slate-200"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pct)}
            aria-label={`${row.title} received`}
          >
            <div className={`h-full rounded-full ${barTone}`} style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            of {formatMoney(row.amount)}
          </p>
        </div>

        <div className="flex items-center gap-1">
          <Button
            size="sm"
            variant={done ? "secondary" : "primary"}
            onClick={() => onReceive(row)}
          >
            {done ? "Add payment" : "Record"}
          </Button>
          <RowMenu
            label={row.title}
            canDelete={row.received <= 0}
            onEdit={() => onEdit(row)}
            onDelete={() => onDelete(row)}
          />
        </div>
      </div>

      {payments > 0 && (
        <div className="px-4 pb-3 sm:px-5">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={open}
            className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900"
          >
            <ChevronRight
              className={`size-3.5 transition-transform ${open ? "rotate-90" : ""}`}
            />
            {payments} {payments === 1 ? "payment" : "payments"}
          </button>
          {open && (
            <ul className="mt-1.5 ml-1.5 max-w-sm space-y-0.5 border-l-2 border-slate-200 pl-3 text-xs">
              {row.receipts.map((receipt) => (
                <li key={receipt._id} className="flex justify-between gap-4 text-slate-600">
                  <span>
                    {formatDay(receipt.entryDate)}
                    {receipt.month !== monthKey && (
                      <span className="text-slate-400"> · banked in {receipt.month}</span>
                    )}
                  </span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatMoney(receipt.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  );
}

function RowMenu({
  label,
  canDelete,
  onEdit,
  onDelete,
}: {
  label: string;
  canDelete: boolean;
  onEdit: () => void;
  onDelete: () => void;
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

  const itemClass =
    "block w-full rounded-md px-2.5 py-1.5 text-left text-sm hover:bg-slate-100 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent";

  return (
    <div ref={ref} className="relative">
      <Button
        size="icon-sm"
        variant="ghost"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`More actions for ${label}`}
      >
        <MoreHorizontal />
      </Button>
      {open && (
        <div
          role="menu"
          className="absolute right-0 top-full z-20 mt-1 min-w-40 rounded-lg border border-slate-200 bg-white p-1 shadow-lg"
        >
          <button
            type="button"
            role="menuitem"
            className={`${itemClass} text-slate-900`}
            onClick={() => {
              setOpen(false);
              onEdit();
            }}
          >
            Edit amount
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={!canDelete}
            title={
              canDelete
                ? undefined
                : "Money has been received against this row, so it cannot be deleted"
            }
            className={`${itemClass} text-red-700`}
            onClick={() => {
              setOpen(false);
              onDelete();
            }}
          >
            Delete
          </button>
        </div>
      )}
    </div>
  );
}
