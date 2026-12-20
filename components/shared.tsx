"use client"

import type { ReactNode } from "react"
import type { LucideIcon } from "lucide-react"
import { Banknote, BookOpen, Layers, PackageX, Smartphone, TriangleAlert } from "lucide-react"
import { cn } from "cn"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { formatQuantity } from "@/lib/format"
import type { PaymentMethod, SaleUnit } from "@/lib/types"

/* ── Encabezado de página ─────────────────────────────────────── */

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: string
  actions?: ReactNode
}) {
  return (
    <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h2 className="text-balance text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-pretty text-sm leading-relaxed text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  )
}

/* ── Tarjeta KPI ──────────────────────────────────────────────── */

const KPI_TONES: Record<string, string> = {
  primary: "bg-brand-soft text-primary ring-1 ring-inset ring-primary/20",
  warning: "bg-warning-soft text-warning ring-1 ring-inset ring-warning/20",
  info: "bg-info-soft text-info ring-1 ring-inset ring-info/20",
  neutral: "bg-panel-2 text-muted-foreground ring-1 ring-inset ring-border",
}

export function KpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = "neutral",
  footer,
}: {
  label: string
  value: string
  hint?: string
  icon: LucideIcon
  tone?: keyof typeof KPI_TONES
  footer?: ReactNode
}) {
  return (
    <Card
      className="min-w-0 gap-2.5 border-border/80 bg-card py-4 shadow-none"
      style={{ containerType: "inline-size" }}
    >
      <CardHeader className="flex flex-row items-center justify-between gap-2 px-4">
        <CardTitle className="min-w-0 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {label}
        </CardTitle>
        <span className={cn("grid size-7 shrink-0 place-items-center rounded-md", KPI_TONES[tone])}>
          <Icon className="size-3.5" aria-hidden />
        </span>
      </CardHeader>
      <CardContent className="min-w-0 px-4">
        <p
          className="max-w-full whitespace-nowrap font-semibold leading-none tracking-tight text-foreground tabular-nums"
          style={{ fontSize: "clamp(0.95rem, 8.5cqw, 1.85rem)" }}
        >
          {value}
        </p>
        {hint ? <p className="mt-2 text-pretty text-xs leading-relaxed text-muted-foreground">{hint}</p> : null}
        {footer ? <div className="mt-2.5">{footer}</div> : null}
      </CardContent>
    </Card>
  )
}

/* ── Indicadores de dominio ───────────────────────────────────── */

export function UnitBadge({ unit }: { unit: SaleUnit }) {
  return (
    <Badge
      variant="outline"
      className="border-border bg-panel-2/60 font-mono text-[11px] font-medium text-muted-foreground"
    >
      {unit === "kg" ? "Kg" : "Unidad"}
    </Badge>
  )
}

export function StockPill({
  quantity,
  minStock,
  unit,
}: {
  quantity: number
  minStock?: number
  unit: SaleUnit
}) {
  const out = quantity <= 0
  const low = !out && minStock !== undefined && quantity <= minStock
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-semibold tabular-nums",
        out
          ? "border-danger/30 bg-danger-soft text-danger"
          : low
            ? "border-warning/30 bg-warning-soft text-warning"
            : "border-border bg-panel-2/60 text-foreground"
      )}
    >
      {out ? (
        <PackageX className="size-3.5 shrink-0" aria-hidden />
      ) : low ? (
        <TriangleAlert className="size-3.5 shrink-0" aria-hidden />
      ) : null}
      <span>{formatQuantity(quantity, unit)}</span>
      {out ? <span className="font-medium">· Agotado</span> : null}
      {low ? <span className="font-medium">· Bajo</span> : null}
    </span>
  )
}

const PAYMENT_STYLES: Record<PaymentMethod, { className: string; icon: LucideIcon }> = {
  Efectivo: { className: "border-primary/30 bg-brand-soft text-primary", icon: Banknote },
  Transferencia: { className: "border-info/30 bg-info-soft text-info", icon: Smartphone },
  Fiado: { className: "border-warning/30 bg-warning-soft text-warning", icon: BookOpen },
  Mixto: { className: "border-border bg-panel-2/70 text-foreground", icon: Layers },
}

export function PaymentBadge({ method, className }: { method: PaymentMethod; className?: string }) {
  const style = PAYMENT_STYLES[method]
  const Icon = style.icon
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-0.5 text-xs font-medium",
        style.className,
        className
      )}
    >
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {method}
    </span>
  )
}

/* ── Estado vacío ─────────────────────────────────────────────── */

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon
  title: string
  description: string
  action?: ReactNode
  className?: string
}) {
  return (
    <Empty className={cn("gap-4 border border-dashed border-border bg-panel/40 py-10 md:py-12", className)}>
      <EmptyHeader>
        <EmptyMedia variant="icon" className="bg-brand-soft text-primary">
          <Icon aria-hidden />
        </EmptyMedia>
        <EmptyTitle className="text-base font-semibold">{title}</EmptyTitle>
        <EmptyDescription className="text-sm leading-relaxed">{description}</EmptyDescription>
      </EmptyHeader>
      {action ? <EmptyContent className="flex-row flex-wrap justify-center gap-2">{action}</EmptyContent> : null}
    </Empty>
  )
}

/* ── Confirmación destructiva ─────────────────────────────────── */

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  destructive = false,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: ReactNode
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
  onConfirm: () => void
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction variant={destructive ? "destructive" : "default"} onClick={onConfirm}>
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
