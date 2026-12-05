"use client";

import { useMemo, useState } from "react";

import { formatMoney } from "@/components/bank/format";
import type { BankYearMonth } from "@/types/bank";

interface BankYearChartProps {
  months: BankYearMonth[];
  activeMonth: string; // "YYYY-MM"
  onSelect: (month: string) => void;
}

type Mode = "both" | "bars" | "balance";

const MODES: { key: Mode; label: string }[] = [
  { key: "both", label: "In / out + balance" },
  { key: "bars", label: "In / out" },
  { key: "balance", label: "Balance only" },
];

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const shortName = (key: string) => MONTH_NAMES[Number(key.slice(5, 7)) - 1];

// 510 -> "+510", 4200 -> "+4.2k", -1500 -> "−1.5k"
function compactNet(value: number) {
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  const abs = Math.abs(value);
  const text =
    abs >= 1_000_000
      ? `${(abs / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`
      : abs >= 1000
        ? `${(abs / 1000).toFixed(1).replace(/\.0$/, "")}k`
        : String(Math.round(abs));
  return `${sign}${text}`;
}

// Axis label: 20000 -> "20k"
function axisLabel(value: number) {
  const abs = Math.abs(value);
  const sign = value < 0 ? "−" : "";
  if (abs >= 1_000_000) return `${sign}${abs / 1_000_000}M`;
  if (abs >= 1000) return `${sign}${abs / 1000}k`;
  return `${sign}${abs}`;
}

// A round step (1, 2 or 5 times a power of ten) that gives about four grid lines.
function niceStep(range: number) {
  const raw = Math.max(range, 1) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const fraction = raw / magnitude;
  const factor = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return factor * magnitude;
}

const signTone = (value: number) => (value >= 0 ? "#047857" : "#b91c1c");

// Drawing area, in SVG units. The SVG scales to the width of its card.
const W = 760;
const H = 290;
const PAD = { left: 46, right: 8, top: 10, bottom: 44 };
const PLOT_W = W - PAD.left - PAD.right;
const PLOT_H = H - PAD.top - PAD.bottom;

/**
 * Money in and out per month (bars) with the closing balance (line), drawn as
 * plain SVG with no chart library. The bars share one scale, so months can be
 * compared. A balance moved between months does not change the bars, but it
 * does move the line.
 */
export default function BankYearChart({ months, activeMonth, onSelect }: BankYearChartProps) {
  const [mode, setMode] = useState<Mode>("both");
  const [hovered, setHovered] = useState<number | null>(null);

  const geometry = useMemo(() => {
    const values: number[] = [0];
    for (const m of months) {
      if (mode !== "balance") values.push(m.income, m.outflows);
      if (mode !== "bars") values.push(m.closing);
    }
    const rawHigh = Math.max(...values);
    const rawLow = Math.min(...values);
    const step = niceStep(rawHigh - rawLow);
    const low = Math.floor(rawLow / step) * step;
    const high = Math.max(Math.ceil(rawHigh / step) * step, low + step);

    const y = (value: number) =>
      PAD.top + PLOT_H - ((value - low) / (high - low)) * PLOT_H;

    const ticks: number[] = [];
    for (let v = low; v <= high + step / 2; v += step) ticks.push(v);

    return { y, ticks, zero: y(0) };
  }, [months, mode]);

  const totals = useMemo(() => {
    const income = months.reduce((sum, m) => sum + m.income, 0);
    const outflows = months.reduce((sum, m) => sum + m.outflows, 0);
    return {
      income,
      outflows,
      net: income - outflows,
      closing: months.length ? months[months.length - 1].closing : 0,
    };
  }, [months]);

  if (months.length === 0) {
    return <p className="text-sm text-slate-500">No months to show for this year.</p>;
  }

  const { y, ticks, zero } = geometry;
  const step = PLOT_W / months.length;
  const centerX = (i: number) => PAD.left + step * i + step / 2;
  const barWidth = Math.min(14, step * 0.2);

  const points = months.map((m, i) => [centerX(i), y(m.closing)] as const);
  const linePath = points.map(([x, py]) => `${x},${py}`).join(" L");

  // Tooltip follows the month being pointed at; on touch, a tap shows it.
  const tipIndex = hovered;
  const tip = tipIndex !== null ? months[tipIndex] : null;
  const tipMoved = tip ? tip.movedIn - tip.movedOut : 0;
  const tipLeft =
    tipIndex !== null
      ? Math.min(Math.max((centerX(tipIndex) / W) * 100, 14), 86)
      : 0;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Chart view"
          className="flex gap-1 rounded-full bg-slate-100 p-0.5"
        >
          {MODES.map((item) => {
            const on = mode === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-pressed={on}
                onClick={() => setMode(item.key)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  on
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <dl className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-4">
        <Total label="Money in" value={formatMoney(totals.income)} tone="text-emerald-700" />
        <Total label="Money out" value={formatMoney(totals.outflows)} tone="text-red-700" />
        <Total
          label="Result for the year"
          value={`${totals.net >= 0 ? "+" : "−"}${formatMoney(Math.abs(totals.net))}`}
          tone={totals.net >= 0 ? "text-emerald-700" : "text-red-700"}
        />
        <Total label="Closing balance (year end)" value={formatMoney(totals.closing)} />
      </dl>

      <div className="relative">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full overflow-visible"
          role="group"
          aria-label="Money in, money out and closing balance by month"
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={y(tick)}
                y2={y(tick)}
                stroke="#e2e8f0"
                strokeDasharray={tick === 0 ? undefined : "3 3"}
              />
              <text
                x={PAD.left - 8}
                y={y(tick) + 4}
                textAnchor="end"
                fontSize={11}
                fill="#64748b"
              >
                {axisLabel(tick)}
              </text>
            </g>
          ))}

          {months.map((m, i) => {
            const cx = centerX(i);
            const active = m.month === activeMonth;
            const idle = m.income === 0 && m.outflows === 0;

            return (
              <g
                key={m.month}
                role="button"
                tabIndex={0}
                aria-label={`${shortName(m.month)}: money in ${formatMoney(m.income)}, money out ${formatMoney(m.outflows)}, closing ${formatMoney(m.closing)}`}
                aria-pressed={active}
                opacity={idle ? 0.4 : 1}
                style={{ cursor: "pointer", outline: "none" }}
                onPointerEnter={() => setHovered(i)}
                onPointerLeave={() => setHovered(null)}
                onFocus={() => setHovered(i)}
                onBlur={() => setHovered(null)}
                onClick={() => onSelect(m.month)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onSelect(m.month);
                  }
                }}
              >
                <rect
                  x={PAD.left + step * i + 2}
                  y={PAD.top}
                  width={step - 4}
                  height={PLOT_H + PAD.bottom - 4}
                  rx={8}
                  fill={active ? "#eff6ff" : hovered === i ? "#f8fafc" : "transparent"}
                  stroke={active ? "#bfdbfe" : "none"}
                />

                {mode !== "balance" && (
                  <>
                    <rect
                      x={cx - barWidth - 1.5}
                      y={Math.min(y(m.income), zero)}
                      width={barWidth}
                      height={Math.abs(zero - y(m.income))}
                      rx={3}
                      fill="#10b981"
                    />
                    <rect
                      x={cx + 1.5}
                      y={Math.min(y(m.outflows), zero)}
                      width={barWidth}
                      height={Math.abs(zero - y(m.outflows))}
                      rx={3}
                      fill="#f87171"
                    />
                  </>
                )}

                <text
                  x={cx}
                  y={H - 24}
                  textAnchor="middle"
                  fontSize={12}
                  fontWeight={active ? 700 : 400}
                  fill={active ? "#1d4ed8" : "#64748b"}
                >
                  {shortName(m.month)}
                </text>
                <text
                  x={cx}
                  y={H - 8}
                  textAnchor="middle"
                  fontSize={11}
                  fontWeight={600}
                  fill={idle ? "#64748b" : signTone(m.net)}
                >
                  {idle ? "–" : compactNet(m.net)}
                </text>
              </g>
            );
          })}

          {mode !== "bars" && (
            <g pointerEvents="none">
              {mode === "balance" && (
                <path
                  d={`M${points[0][0]},${zero} L${linePath} L${points[points.length - 1][0]},${zero}Z`}
                  fill="#2563eb"
                  opacity={0.08}
                />
              )}
              <path
                d={`M${linePath}`}
                fill="none"
                stroke="#2563eb"
                strokeWidth={2.5}
                strokeLinejoin="round"
              />
              {points.map(([px, py], i) => (
                <circle
                  key={months[i].month}
                  cx={px}
                  cy={py}
                  r={months[i].month === activeMonth ? 5 : 3.5}
                  fill="#fff"
                  stroke="#2563eb"
                  strokeWidth={2}
                />
              ))}
            </g>
          )}
        </svg>

        {tip && (
          <div
            role="status"
            className="pointer-events-none absolute top-1.5 z-10 w-44 -translate-x-1/2 rounded-lg bg-slate-900 px-3 py-2.5 text-xs text-white shadow-lg"
            style={{ left: `${tipLeft}%` }}
          >
            <p className="mb-1 text-[13px] font-semibold">
              {shortName(tip.month)} {tip.month.slice(0, 4)}
            </p>
            <TipRow label="Money in" value={formatMoney(tip.income)} tone="text-emerald-300" />
            <TipRow label="Money out" value={formatMoney(tip.outflows)} tone="text-red-300" />
            <TipRow
              label="Result"
              value={compactNet(tip.net)}
              tone={tip.net >= 0 ? "text-emerald-300" : "text-red-300"}
            />
            {tipMoved !== 0 && (
              <TipRow label="Moved balance" value={compactNet(tipMoved)} />
            )}
            <div className="mt-1 flex justify-between gap-3 border-t border-slate-700 pt-1 font-semibold">
              <span>Closing balance</span>
              <span className="tabular-nums">{formatMoney(tip.closing)}</span>
            </div>
          </div>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
        {mode !== "balance" && (
          <>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-emerald-500" /> Money in
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-red-400" /> Money out
            </span>
          </>
        )}
        {mode !== "bars" && (
          <span className="inline-flex items-center gap-1.5">
            <span className="size-2.5 rounded-full border-2 border-blue-600 bg-white" />
            Closing balance
          </span>
        )}
        <span>Figure under each month = result (in − out)</span>
      </div>
    </div>
  );
}

function Total({ label, value, tone = "text-slate-900" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="bg-white px-3 py-2">
      <dt className="text-[11px] text-slate-500">{label}</dt>
      <dd className={`text-[15px] font-semibold tabular-nums ${tone}`}>{value}</dd>
    </div>
  );
}

function TipRow({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex justify-between gap-3 py-px">
      <span>{label}</span>
      <span className={`tabular-nums ${tone ?? ""}`}>{value}</span>
    </div>
  );
}
