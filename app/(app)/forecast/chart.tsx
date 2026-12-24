"use client";

import { CartesianGrid, Line, LineChart, ReferenceDot, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { formatMonth } from "@/lib/domain/dates";

export type ChartProps = { points: { month: string; balance: number; pace?: number }[]; lowest: { month: string; balance: number }; safety: number };

const short = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const rupees = (paise: number) => `₹${short.format(Math.round(paise / 100))}`;

/** Decoration for those who can see it: the table below carries the same figures. */
export default function ForecastChart({ points, lowest, safety }: ChartProps) {
  return (
    <div aria-hidden className="h-56 w-full text-[0.8125rem]">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 20, right: 28, bottom: 0, left: 0 }} accessibilityLayer={false}>
          <CartesianGrid stroke="var(--rule)" vertical={false} />
          <XAxis dataKey="month" tickFormatter={(month: string) => formatMonth(month).slice(0, 3)} stroke="var(--ink-soft)" tickLine={false} />
          <YAxis tickFormatter={rupees} stroke="var(--ink-soft)" tickLine={false} axisLine={false} width={56} domain={[(min: number) => Math.min(min, safety), (max: number) => Math.max(max, safety)]} />
          <ReferenceLine y={safety} stroke="var(--debit)" strokeDasharray="4 4" label={{ value: "Safety", position: "insideBottomRight", fill: "var(--ink-soft)" }} />
          <Line dataKey="pace" stroke="var(--ink-soft)" strokeWidth={1} strokeDasharray="2 3" dot={false} isAnimationActive={false} />
          <Line dataKey="balance" stroke="var(--link)" strokeWidth={2} dot={false} isAnimationActive={false} />
          <ReferenceDot x={lowest.month} y={lowest.balance} r={5} fill="var(--ink)" stroke="var(--page)" label={{ value: "Lowest", position: "top", fill: "var(--ink)" }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
