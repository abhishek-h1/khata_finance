"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { formatDay } from "@/lib/domain/dates";

const short = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
const rupees = (paise: number) => `${paise < 0 ? "−" : ""}₹${short.format(Math.abs(Math.round(paise / 100)))}`;

/** Decoration for those who can see it: the list below carries the same figures. */
export default function NetWorthChart({ points }: { points: { date: string; net: number }[] }) {
  return (
    <div aria-hidden className="h-56 w-full text-[0.8125rem]">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 12, right: 12, bottom: 0, left: 0 }} accessibilityLayer={false}>
          <CartesianGrid stroke="var(--rule)" vertical={false} />
          <XAxis dataKey="date" tickFormatter={(date: string) => formatDay(date).replace(/ \d{4}$/, "")} stroke="var(--ink-soft)" tickLine={false} minTickGap={24} />
          <YAxis tickFormatter={rupees} stroke="var(--ink-soft)" tickLine={false} axisLine={false} width={56} domain={["auto", "auto"]} />
          <Line dataKey="net" stroke="var(--link)" strokeWidth={2} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
