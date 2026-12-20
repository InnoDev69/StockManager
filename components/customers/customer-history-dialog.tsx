"use client"

import { useMemo } from "react"
import { BookOpen, HandCoins, History } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { customerDebt, saleCredit, saleNumberLabel } from "@/lib/domain"
import { formatCurrency, formatDateTime, pluralize } from "@/lib/format"
import { useStockly } from "@/lib/store"
import type { Customer } from "@/lib/types"

interface CustomerHistoryDialogProps {
  customer: Customer | null
  onOpenChange: (open: boolean) => void
  onPay: (customer: Customer) => void
}

interface HistoryEntry {
  id: string
  date: string
  kind: "venta" | "abono"
  title: string
  detail: string
  amount: number
}

export function CustomerHistoryDialog({ customer, onOpenChange, onPay }: CustomerHistoryDialogProps) {
  const { state } = useStockly()

  const entries = useMemo<HistoryEntry[]>(() => {
    if (!customer) return []
    const saleEntries: HistoryEntry[] = state.sales
      .filter((sale) => sale.customerId === customer.id && saleCredit(sale) > 0)
      .map((sale) => ({
        id: sale.id,
        date: sale.date,
        kind: "venta",
        title: `Venta ${saleNumberLabel(sale.number)} · ${sale.paymentMethod}`,
        detail: sale.note || pluralize(sale.items.length, "producto", "productos"),
        amount: saleCredit(sale),
      }))
    const paymentEntries: HistoryEntry[] = state.payments
      .filter((payment) => payment.customerId === customer.id)
      .map((payment) => ({
        id: payment.id,
        date: payment.date,
        kind: "abono",
        title: `Abono · ${payment.method}`,
        detail: payment.note,
        amount: payment.amount,
      }))
    return [...saleEntries, ...paymentEntries].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
    )
  }, [customer, state.sales, state.payments])

  const totalCharged = useMemo(
    () =>
      entries
        .filter((entry) => entry.kind === "venta")
        .reduce((sum, entry) => sum + entry.amount, 0),
    [entries]
  )
  const totalPaid = useMemo(
    () =>
      entries
        .filter((entry) => entry.kind === "abono")
        .reduce((sum, entry) => sum + entry.amount, 0),
    [entries]
  )
  const balance = customer ? customerDebt(state, customer.id) : 0

  return (
    <Dialog
      open={customer !== null}
      onOpenChange={(open) => {
        if (!open) onOpenChange(false)
      }}
    >
      <DialogContent className="w-[calc(100%-1.5rem)] sm:max-w-lg">
        {customer ? (
          <>
            <DialogHeader>
              <DialogTitle>Historial de fiados</DialogTitle>
              <DialogDescription>
                {customer.name}
                {customer.phone ? ` · ${customer.phone}` : ""}
              </DialogDescription>
            </DialogHeader>

            <div className="grid grid-cols-3 gap-2">
              <div className="min-w-0 rounded-lg border border-border bg-panel/50 p-3">
                <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Fiado
                </span>
                <span className="mt-1 block text-sm font-semibold text-foreground tabular-nums">
                  {formatCurrency(totalCharged)}
                </span>
              </div>
              <div className="min-w-0 rounded-lg border border-border bg-panel/50 p-3">
                <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Abonado
                </span>
                <span className="mt-1 block text-sm font-semibold text-primary tabular-nums">
                  {formatCurrency(totalPaid)}
                </span>
              </div>
              <div className="min-w-0 rounded-lg border border-border bg-panel/50 p-3">
                <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Saldo
                </span>
                <span
                  className={
                    balance > 0
                      ? "mt-1 block text-sm font-semibold text-warning tabular-nums"
                      : "mt-1 block text-sm font-semibold text-foreground tabular-nums"
                  }
                >
                  {formatCurrency(balance)}
                </span>
              </div>
            </div>

            {entries.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-border bg-panel/40 px-4 py-8 text-center">
                <History className="size-5 text-muted-foreground" aria-hidden />
                <p className="text-sm font-medium text-foreground">Sin movimientos todavía</p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Las ventas fiadas y los abonos de este cliente aparecerán aquí.
                </p>
              </div>
            ) : (
              <ul className="scrollbar-thin flex max-h-72 flex-col divide-y divide-border overflow-y-auto rounded-lg border border-border">
                {entries.map((entry) => (
                  <li key={`${entry.kind}-${entry.id}`} className="flex items-start justify-between gap-3 px-3 py-2.5">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <span
                        className={
                          entry.kind === "venta"
                            ? "mt-0.5 grid size-7 shrink-0 place-items-center rounded-md bg-warning-soft text-warning ring-1 ring-inset ring-warning/20"
                            : "mt-0.5 grid size-7 shrink-0 place-items-center rounded-md bg-brand-soft text-primary ring-1 ring-inset ring-primary/20"
                        }
                      >
                        {entry.kind === "venta" ? (
                          <BookOpen className="size-3.5" aria-hidden />
                        ) : (
                          <HandCoins className="size-3.5" aria-hidden />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-sm font-medium text-foreground">{entry.title}</p>
                          <Badge
                            variant="outline"
                            className={
                              entry.kind === "venta"
                                ? "border-warning/30 bg-warning-soft text-[10px] text-warning"
                                : "border-primary/30 bg-brand-soft text-[10px] text-primary"
                            }
                          >
                            {entry.kind === "venta" ? "Fiado" : "Abono"}
                          </Badge>
                        </div>
                        <p className="mt-0.5 break-words text-[11px] text-muted-foreground">
                          {formatDateTime(entry.date)} · {entry.detail}
                        </p>
                      </div>
                    </div>
                    <span
                      className={
                        entry.kind === "venta"
                          ? "shrink-0 text-sm font-semibold whitespace-nowrap text-warning tabular-nums"
                          : "shrink-0 text-sm font-semibold whitespace-nowrap text-primary tabular-nums"
                      }
                    >
                      {entry.kind === "venta" ? "+" : "−"} {formatCurrency(entry.amount)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cerrar
              </Button>
              <Button
                type="button"
                onClick={() => onPay(customer)}
                disabled={balance <= 0}
              >
                <HandCoins data-icon="inline-start" aria-hidden />
                Registrar abono
              </Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
