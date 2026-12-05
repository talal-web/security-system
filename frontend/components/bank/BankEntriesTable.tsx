"use client";

import { Fragment, useMemo, useState } from "react";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Banknote,
  ChevronRight,
  HandCoins,
  Lock,
  Pencil,
  PiggyBank,
  Trash2,
  type LucideIcon,
} from "lucide-react";

import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/States";
import { formatMoney } from "@/components/bank/format";
import {
  BANK_KIND_LABELS,
  type BankEntry,
  type BankEntryKind,
} from "@/types/bank";

interface BankEntriesTableProps {
  entries: BankEntry[];
  onEdit: (entry: BankEntry) => void;
  onDelete: (entry: BankEntry) => void;
  /** Undo a balance move. Receives the transfer ID shared by both entries. */
  onUndoTransfer: (transferId: string) => void;
}

const SOURCE_LABELS: Record<string, string> = {
  Invoice: "From invoice",
  Payroll: "From payroll",
  Bonus: "From bonus",
  Advance: "From advance",
  Transfer: "Balance move",
};

// Kinds that create one entry per employee. Several on the same day collapse
// into one row that opens on click.
const GROUPED_KINDS: BankEntryKind[] = ["salary", "advance"];

type Filter = "all" | "in" | "out" | "grouped";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "in", label: "Money in" },
  { key: "out", label: "Money out" },
  { key: "grouped", label: "Salary & advances" },
];

interface KindStyle {
  icon: LucideIcon;
  /** Icon circle colours. */
  circle: string;
  /** Small kind badge colours. */
  badge: string;
}

const KIND_STYLES: Record<BankEntryKind, KindStyle> = {
  income: { icon: ArrowDownLeft, circle: "bg-emerald-50 text-emerald-700", badge: "bg-emerald-50 text-emerald-700" },
  rent: { icon: ArrowUpRight, circle: "bg-red-50 text-red-700", badge: "bg-red-50 text-red-700" },
  expense: { icon: ArrowUpRight, circle: "bg-red-50 text-red-700", badge: "bg-red-50 text-red-700" },
  salary: { icon: Banknote, circle: "bg-blue-50 text-blue-700", badge: "bg-blue-50 text-blue-700" },
  advance: { icon: HandCoins, circle: "bg-amber-50 text-amber-700", badge: "bg-amber-50 text-amber-700" },
  savings_deposit: { icon: PiggyBank, circle: "bg-violet-50 text-violet-700", badge: "bg-violet-50 text-violet-700" },
  savings_withdrawal: { icon: PiggyBank, circle: "bg-violet-50 text-violet-700", badge: "bg-violet-50 text-violet-700" },
  transfer_out: { icon: ArrowLeftRight, circle: "bg-slate-100 text-slate-600", badge: "bg-slate-100 text-slate-600" },
  transfer_in: { icon: ArrowLeftRight, circle: "bg-slate-100 text-slate-600", badge: "bg-slate-100 text-slate-600" },
};

const GROUP_LABELS: Partial<Record<BankEntryKind, string>> = {
  salary: "Salary",
  advance: "Advances",
};

const signed = (entry: BankEntry) =>
  entry.direction === "in" ? entry.amount : -entry.amount;

function formatSigned(value: number) {
  if (value === 0) return formatMoney(0);
  return `${value > 0 ? "+" : "−"}${formatMoney(Math.abs(value))}`;
}

const amountTone = (value: number) =>
  value > 0 ? "text-emerald-700" : value < 0 ? "text-red-700" : "text-slate-500";

// "Sat, 28 Nov 2026" (UTC, matching how entry dates are stored)
const dayHeadingFormatter = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const entryTitle = (entry: BankEntry) => {
  if (entry.employee && typeof entry.employee === "object") return entry.employee.name;
  return entry.category || BANK_KIND_LABELS[entry.kind];
};

type Row =
  | { type: "entry"; entry: BankEntry }
  | {
      type: "group";
      key: string;
      kind: BankEntryKind;
      entries: BankEntry[];
      total: number;
    };

interface Day {
  key: string;
  net: number;
  rows: Row[];
}

/**
 * Entries arrive newest first. Group them by day (keeping that order), and
 * within a day collapse salary and advance entries of the same kind when
 * there is more than one.
 */
function buildDays(entries: BankEntry[]): Day[] {
  const byDay = new Map<string, BankEntry[]>();
  for (const entry of entries) {
    const key = entry.entryDate.slice(0, 10);
    const list = byDay.get(key);
    if (list) list.push(entry);
    else byDay.set(key, [entry]);
  }

  return Array.from(byDay, ([key, dayEntries]) => {
    const counts = new Map<BankEntryKind, number>();
    for (const e of dayEntries) counts.set(e.kind, (counts.get(e.kind) ?? 0) + 1);

    const rows: Row[] = [];
    const groups = new Map<BankEntryKind, Extract<Row, { type: "group" }>>();

    for (const entry of dayEntries) {
      const groupable =
        GROUPED_KINDS.includes(entry.kind) && (counts.get(entry.kind) ?? 0) > 1;
      if (!groupable) {
        rows.push({ type: "entry", entry });
        continue;
      }
      let group = groups.get(entry.kind);
      if (!group) {
        group = {
          type: "group",
          key: `${key}:${entry.kind}`,
          kind: entry.kind,
          entries: [],
          total: 0,
        };
        groups.set(entry.kind, group);
        rows.push(group);
      }
      group.entries.push(entry);
      group.total += signed(entry);
    }

    return {
      key,
      net: dayEntries.reduce((sum, e) => sum + signed(e), 0),
      rows,
    };
  });
}

export default function BankEntriesTable({
  entries,
  onEdit,
  onDelete,
  onUndoTransfer,
}: BankEntriesTableProps) {
  const [filter, setFilter] = useState<Filter>("all");
  // Empty set means every group is collapsed.
  const [open, setOpen] = useState<Set<string>>(new Set());

  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const days = useMemo(() => {
    const visible = entries.filter((entry) => {
      if (filter === "in") return entry.direction === "in";
      if (filter === "out") return entry.direction === "out";
      if (filter === "grouped") return GROUPED_KINDS.includes(entry.kind);
      return true;
    });
    return buildDays(visible);
  }, [entries, filter]);

  if (entries.length === 0) {
    return (
      <EmptyState
        title="No bank entries this month"
        description="Record income as it is received, and expenses, rent, advances and savings as they are paid."
      />
    );
  }

  const renderActions = (entry: BankEntry) => {
    const locked = Boolean(entry.source?.kind);

    if (entry.source?.kind === "Transfer" && entry.source.refId) {
      return (
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onUndoTransfer(entry.source!.refId!)}
        >
          Undo move
        </Button>
      );
    }

    if (locked) {
      return (
        <span
          className="inline-flex size-8 items-center justify-center text-slate-400"
          title="Managed on its source"
        >
          <Lock className="size-3.5" aria-label="Managed on its source" />
        </span>
      );
    }

    return (
      <div className="flex gap-1">
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => onEdit(entry)}
          aria-label="Edit entry"
        >
          <Pencil />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onClick={() => onDelete(entry)}
          aria-label="Delete entry"
        >
          <Trash2 />
        </Button>
      </div>
    );
  };

  const renderEntry = (entry: BankEntry, nested = false) => {
    const style = KIND_STYLES[entry.kind];
    const Icon = style.icon;
    const value = signed(entry);
    const detail = [
      entry.employee && typeof entry.employee === "object" ? entry.category : null,
      entry.description,
      entry.source?.kind ? SOURCE_LABELS[entry.source.kind] ?? "Automatic" : null,
    ].filter(Boolean);

    return (
      <li
        key={entry._id}
        className={`group flex items-center gap-3 border-b border-slate-100 py-2.5 pr-4 hover:bg-slate-50 ${
          nested ? "bg-slate-50/60 pl-14" : "pl-4"
        }`}
      >
        {!nested && (
          <span
            className={`flex size-9 shrink-0 items-center justify-center rounded-full ${style.circle}`}
            aria-hidden
          >
            <Icon className="size-4" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium text-slate-900">{entryTitle(entry)}</p>
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
            {!nested && (
              <span
                className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${style.badge}`}
              >
                {BANK_KIND_LABELS[entry.kind]}
              </span>
            )}
            {detail.map((text, i) => (
              <span key={i} className="truncate">
                {text}
              </span>
            ))}
          </p>
        </div>
        <span
          className={`whitespace-nowrap text-right text-[15px] font-semibold tabular-nums ${amountTone(value)}`}
        >
          {formatSigned(value)}
        </span>
        <div className="flex w-[4.5rem] shrink-0 justify-end sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
          {renderActions(entry)}
        </div>
      </li>
    );
  };

  const renderGroup = (group: Extract<Row, { type: "group" }>) => {
    const style = KIND_STYLES[group.kind];
    const Icon = style.icon;
    const isOpen = open.has(group.key);
    const count = group.entries.length;
    const label = GROUP_LABELS[group.kind] ?? BANK_KIND_LABELS[group.kind];

    return (
      <Fragment key={group.key}>
        <li className="border-b border-slate-100">
          <button
            type="button"
            onClick={() => toggle(group.key)}
            aria-expanded={isOpen}
            className="flex w-full items-center gap-3 py-3 pl-4 pr-4 text-left hover:bg-slate-50"
          >
            <span
              className={`flex size-9 shrink-0 items-center justify-center rounded-full ${style.circle}`}
              aria-hidden
            >
              <Icon className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1 font-medium text-slate-900">
                <ChevronRight
                  className={`size-4 shrink-0 text-slate-400 transition-transform ${
                    isOpen ? "rotate-90" : ""
                  }`}
                />
                {label}
                <span className="text-xs font-normal text-slate-500">
                  · {count} {count === 1 ? "employee" : "employees"}
                </span>
              </span>
            </span>
            <span
              className={`whitespace-nowrap text-right text-[15px] font-semibold tabular-nums ${amountTone(group.total)}`}
            >
              {formatSigned(group.total)}
            </span>
            {/* Same width as the action column, so amounts stay aligned. */}
            <span className="hidden w-[4.5rem] shrink-0 sm:block" />
          </button>
        </li>
        {isOpen && group.entries.map((entry) => renderEntry(entry, true))}
      </Fragment>
    );
  };

  return (
    <div>
      <div
        role="group"
        aria-label="Filter entries"
        className="flex flex-wrap gap-1.5 border-b border-slate-200 px-4 py-2.5"
      >
        {FILTERS.map((item) => {
          const active = filter === item.key;
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={active}
              onClick={() => setFilter(item.key)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                active
                  ? "border-slate-900 bg-slate-900 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {days.length === 0 ? (
        <EmptyState
          title="No entries match this filter"
          description="Choose All to see every entry this month."
        />
      ) : (
        days.map((day) => (
          <section key={day.key} aria-label={day.key}>
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-slate-100 px-4 py-1.5 text-xs font-semibold text-slate-600">
              <span>{dayHeadingFormatter.format(new Date(day.key))}</span>
              <span className={`tabular-nums ${amountTone(day.net)}`}>
                {formatSigned(day.net)}
              </span>
            </div>
            <ul>
              {day.rows.map((row) =>
                row.type === "entry" ? renderEntry(row.entry) : renderGroup(row),
              )}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
