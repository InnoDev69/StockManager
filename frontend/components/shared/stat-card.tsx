import type { LucideIcon } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { cn } from "@/lib/utils";

type StatTone = "brand" | "accent" | "warning" | "danger" | "success";

const toneClasses: Record<StatTone, string> = {
  brand: "bg-brand/10 text-brand",
  accent: "bg-primary/15 text-primary",
  warning: "bg-warning/10 text-warning",
  danger: "bg-danger/10 text-danger",
  success: "bg-success/10 text-success",
};

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon: LucideIcon;
  tone?: StatTone;
  className?: string;
  labelClassName?: string;
  valueClassName?: string;
}

export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "brand",
  className,
  labelClassName,
  valueClassName,
}: StatCardProps) {
  return (
    <Card
      className={cn(
        "min-w-0 gap-0 overflow-hidden border-border bg-card py-0",
        className,
      )}
    >
      <CardContent className="flex min-w-0 flex-col gap-2 p-4 sm:p-5">
        <div className="flex min-w-0 items-center justify-between gap-3">
          <p
            className={cn(
              "min-w-0 text-sm font-medium text-pretty text-muted-foreground",
              labelClassName,
            )}
          >
            {label}
          </p>
          <span
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-lg",
              toneClasses[tone],
            )}
          >
            <Icon className="size-4" aria-hidden />
          </span>
        </div>
        <div
          className={cn(
            "min-w-0 text-[clamp(1.35rem,2.2vw,1.95rem)] leading-tight font-semibold tracking-tight text-foreground tabular-nums whitespace-nowrap",
            valueClassName,
          )}
        >
          {value}
        </div>
        {hint ? (
          <p className="min-w-0 text-sm text-pretty text-muted-foreground">{hint}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
