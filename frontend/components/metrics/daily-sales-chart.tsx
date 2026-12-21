"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatCurrency } from "@/lib/format";

export interface DailySalesPoint {
  key: string;
  label: string;
  fullLabel: string;
  total: number;
  count: number;
}

function formatAxisCurrency(value: number): string {
  if (value >= 1000) {
    const thousands = value / 1000;
    return `$${thousands.toLocaleString("es-AR", {
      maximumFractionDigits: thousands >= 100 ? 0 : 1,
    })}k`;
  }
  return `$${value.toLocaleString("es-AR")}`;
}

interface ChartTooltipProps {
  active?: boolean;
  payload?: Array<{ payload?: DailySalesPoint }>;
}

function ChartTooltip({ active, payload }: ChartTooltipProps) {
  const point = active ? payload?.[0]?.payload : undefined;
  if (!point) return null;
  return (
    <div className="min-w-40 rounded-lg border border-line-strong bg-popover px-3 py-2 text-xs shadow-lg">
      <p className="font-medium text-foreground">{point.fullLabel}</p>
      <p className="mt-1 font-semibold text-brand tabular-nums">
        {formatCurrency(point.total)}
      </p>
      <p className="mt-0.5 text-muted-foreground">
        {point.count} {point.count === 1 ? "venta" : "ventas"}
      </p>
    </div>
  );
}

export function DailySalesChart({ data }: { data: DailySalesPoint[] }) {
  return (
    <div className="h-[260px] w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart
          data={data}
          margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
          barCategoryGap="26%"
        >
          <CartesianGrid
            vertical={false}
            stroke="var(--border)"
            strokeDasharray="3 3"
          />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tickMargin={10}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
          />
          <YAxis
            width={54}
            tickLine={false}
            axisLine={false}
            tickMargin={6}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            tickFormatter={formatAxisCurrency}
          />
          <Tooltip
            cursor={{ fill: "var(--accent)", opacity: 0.45 }}
            content={<ChartTooltip />}
            wrapperStyle={{ outline: "none" }}
          />
          <Bar
            dataKey="total"
            name="Vendido"
            fill="var(--brand)"
            background={{ fill: "var(--accent)", fillOpacity: 0.35, radius: 6 }}
            radius={[6, 6, 0, 0]}
            maxBarSize={44}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
