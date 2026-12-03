"use client";

import { HandCoins, Pencil, Plus, Trash2 } from "lucide-react";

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
  partial: { label: "Partly received", tone: "info" },
  received: { label: "Received", tone: "success" },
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
  return (
    <Card>
      <CardHeader
        icon={HandCoins}
        title="Money to receive this month"
        description="What you expect to receive, what has come in, and what is still left. Unreceived money stays in this month."
        actions={
          <Button size="sm" onClick={onAdd}>
            <Plus />
            Add expected amount
          </Button>
        }
      />

      {totals && rows.length > 0 && (
        <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100 text-center">
          <Total label="Expected" value={totals.expected} />
          <Total label="Received" value={totals.received} tone="text-emerald-700" />
          <Total
            label="Still to receive"
            value={totals.remaining}
            tone={totals.remaining > 0 ? "text-amber-700" : "text-slate-900"}
          />
        </div>
      )}

      <CardContent className="p-0">
        {rows.length === 0 ? (
          <EmptyState
            title="Nothing expected yet"
            description="Add the amounts you expect to receive this month, then record each payment as it arrives."
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((row) => {
              const status = STATUS[row.status];
              return (
                <li key={row._id} className="px-4 py-3 sm:px-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium text-slate-900">{row.title}</p>
                        <Badge tone={status.tone}>{status.label}</Badge>
                      </div>
                      {row.note && (
                        <p className="mt-0.5 text-xs text-slate-500">{row.note}</p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Button size="sm" variant="secondary" onClick={() => onReceive(row)}>
                        Record received
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => onEdit(row)}
                        aria-label={`Edit ${row.title}`}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => onDelete(row)}
                        disabled={row.received > 0}
                        title={
                          row.received > 0
                            ? "Money has been received against this row, so it cannot be deleted"
                            : undefined
                        }
                        aria-label={`Delete ${row.title}`}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>

                  <dl className="mt-2 grid grid-cols-3 gap-2 text-sm">
                    <Figure label="Expected" value={row.amount} />
                    <Figure label="Received" value={row.received} tone="text-emerald-700" />
                    <Figure
                      label={row.surplus > 0 ? "Surplus" : "Remaining"}
                      value={row.surplus > 0 ? row.surplus : row.remaining}
                      tone={row.surplus > 0 ? "text-violet-700" : row.remaining > 0 ? "text-amber-700" : undefined}
                    />
                  </dl>

                  {row.receipts.length > 0 && (
                    <ul className="mt-2 space-y-0.5 text-xs text-slate-500">
                      {row.receipts.map((receipt) => (
                        <li key={receipt._id}>
                          {formatMoney(receipt.amount)} on {formatDay(receipt.entryDate)}
                          {receipt.month !== monthKey && (
                            <> - banked in {receipt.month}</>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function Total({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div className="px-3 py-3">
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className={`mt-0.5 text-lg font-semibold ${tone ?? "text-slate-900"}`}>
        {formatMoney(value)}
      </p>
    </div>
  );
}

function Figure({ label, value, tone }: { label: string; value: number; tone?: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className={`font-medium ${tone ?? "text-slate-900"}`}>{formatMoney(value)}</dd>
    </div>
  );
}
