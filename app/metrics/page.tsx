"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import {
  BarChart3,
  CreditCard,
  Package,
  Plus,
  ReceiptText,
  TrendingUp,
  Wallet,
} from "lucide-react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { EmptyState, KpiCard, PageHeader, PaymentBadge } from "@/components/shared"
import { lineTotal, saleCredit } from "@/lib/domain"
import {
  dayKey,
  formatCurrency,
  formatDate,
  formatQuantity,
  pluralize,
  roundMoney,
  roundQuantity,
} from "@/lib/format"
import { useStockly } from "@/lib/store"
import { PAYMENT_METHODS, type PaymentMethod, type SaleUnit } from "@/lib/types"

type Period = "7d" | "30d" | "all"

const PERIOD_DAYS: Record<Exclude<Period, "all">, number> = { "7d": 7, "30d": 30 }

export default function MetricsPage() {
  const { sales, todayTotal } = useStockly()
  const [period, setPeriod] = useState<Period>("7d")

  const now = new Date()

  const periodSales = useMemo(() => {
    if (period === "all") return sales
    const days = PERIOD_DAYS[period]
    const start = new Date(now)
    start.setHours(0, 0, 0, 0)
    start.setDate(start.getDate() - (days - 1))
    return sales.filter((sale) => new Date(sale.date).getTime() >= start.getTime())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sales, period])

  const revenue = useMemo(
    () => roundMoney(periodSales.reduce((sum, sale) => sum + sale.total, 0)),
    [periodSales]
  )
  const averageTicket = periodSales.length > 0 ? roundMoney(revenue / periodSales.length) : 0
  const creditSold = useMemo(
    () => roundMoney(periodSales.reduce((sum, sale) => sum + saleCredit(sale), 0)),
    [periodSales]
  )

  const chartDays = period === "7d" ? 7 : 14

  const dailyBuckets = useMemo(() => {
    const buckets: Array<{ key: string; label: string; total: number; count: number; isToday: boolean }> = []
    for (let offset = chartDays - 1; offset >= 0; offset -= 1) {
      const date = new Date(now)
      date.setHours(0, 0, 0, 0)
      date.setDate(date.getDate() - offset)
      const key = dayKey(date)
      buckets.push({
        key,
        label: `${key.slice(8, 10)}/${key.slice(5, 7)}`,
        total: 0,
        count: 0,
        isToday: offset === 0,
      })
    }
    const index = new Map(buckets.map((bucket, position) => [bucket.key, position]))
    for (const sale of sales) {
      const position = index.get(dayKey(sale.date))
      if (position === undefined) continue
      buckets[position].total = roundMoney(buckets[position].total + sale.total)
      buckets[position].count += 1
    }
    return buckets
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sales, chartDays])

  const chartMax = Math.max(...dailyBuckets.map((bucket) => bucket.total), 0)

  const paymentBreakdown = useMemo(() => {
    const totals = new Map<PaymentMethod, { count: number; amount: number }>()
    for (const method of PAYMENT_METHODS) totals.set(method, { count: 0, amount: 0 })
    for (const sale of periodSales) {
      const entry = totals.get(sale.paymentMethod)
      if (!entry) continue
      entry.count += 1
      entry.amount = roundMoney(entry.amount + sale.total)
    }
    return PAYMENT_METHODS.map((method) => {
      const entry = totals.get(method) ?? { count: 0, amount: 0 }
      return {
        method,
        count: entry.count,
        amount: entry.amount,
        share: revenue > 0 ? Math.round((entry.amount / revenue) * 100) : 0,
      }
    })
  }, [periodSales, revenue])

  const topProducts = useMemo(() => {
    const map = new Map<
      string,
      { productId: string; name: string; unit: SaleUnit; quantity: number; revenue: number; count: number }
    >()
    for (const sale of periodSales) {
      for (const item of sale.items) {
        const existing = map.get(item.productId)
        const revenueItem = lineTotal(item)
        if (existing) {
          existing.quantity = roundQuantity(existing.quantity + item.quantity)
          existing.revenue = roundMoney(existing.revenue + revenueItem)
          existing.count += 1
        } else {
          map.set(item.productId, {
            productId: item.productId,
            name: item.name,
            unit: item.unit,
            quantity: item.quantity,
            revenue: revenueItem,
            count: 1,
          })
        }
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5)
  }, [periodSales])

  const topMax = Math.max(...topProducts.map((product) => product.revenue), 0)

  const periodLabel =
    period === "7d" ? "Últimos 7 días" : period === "30d" ? "Últimos 30 días" : "Histórico completo"

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Reportes"
        description="Analiza los ingresos, los productos más vendidos y la distribución de los medios de pago."
        actions={
          <>
            <ToggleGroup
              type="single"
              value={period}
              onValueChange={(value) => {
                if (value === "7d" || value === "30d" || value === "all") setPeriod(value)
              }}
              variant="outline"
              aria-label="Periodo del reporte"
              className="h-9"
            >
              <ToggleGroupItem
                value="7d"
                className="px-3 text-xs data-[state=on]:bg-brand-soft data-[state=on]:text-primary"
              >
                7 días
              </ToggleGroupItem>
              <ToggleGroupItem
                value="30d"
                className="px-3 text-xs data-[state=on]:bg-brand-soft data-[state=on]:text-primary"
              >
                30 días
              </ToggleGroupItem>
              <ToggleGroupItem
                value="all"
                className="px-3 text-xs data-[state=on]:bg-brand-soft data-[state=on]:text-primary"
              >
                Todo
              </ToggleGroupItem>
            </ToggleGroup>
            <Button asChild>
              <Link href="/sales/new">
                <Plus data-icon="inline-start" aria-hidden />
                Nueva venta
              </Link>
            </Button>
          </>
        }
      />

      {sales.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="Aún no hay datos para reportar"
          description="Registra ventas en el punto de venta y aquí verás los ingresos por día, los productos estrella y los medios de pago."
          action={
            <Button asChild>
              <Link href="/sales/new">Ir a Nueva venta</Link>
            </Button>
          }
        />
      ) : (
        <>
          <section aria-label="Indicadores del periodo" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            <KpiCard
              label="Ingresos del periodo"
              value={formatCurrency(revenue)}
              hint={periodLabel}
              icon={TrendingUp}
              tone="primary"
            />
            <KpiCard
              label="Ventas realizadas"
              value={String(periodSales.length)}
              hint={pluralize(periodSales.length, "transacción registrada", "transacciones registradas")}
              icon={ReceiptText}
              tone="neutral"
            />
            <KpiCard
              label="Ticket promedio"
              value={formatCurrency(averageTicket)}
              hint="Ingresos divididos entre las ventas del periodo"
              icon={CreditCard}
              tone="info"
            />
            <KpiCard
              label="Fiado generado"
              value={formatCurrency(creditSold)}
              hint="Saldo a crédito de las ventas fiadas y mixtas"
              icon={Wallet}
              tone="warning"
            />
          </section>

          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
            {/* Ingresos por día */}
            <Card className="min-w-0 gap-4 py-4 shadow-none">
              <CardHeader className="gap-1 px-4">
                <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  Ingresos por día
                </CardTitle>
                <CardDescription className="text-xs">
                  {period === "7d" ? "Últimos 7 días" : "Últimos 14 días"} · Hoy vas{" "}
                  <span className="font-medium text-foreground tabular-nums">{formatCurrency(todayTotal)}</span>
                </CardDescription>
              </CardHeader>
              <CardContent className="px-4">
                <div className="flex h-44 items-end gap-1.5 sm:gap-2" role="img" aria-label="Gráfico de ingresos por día">
                  {dailyBuckets.map((bucket) => {
                    const height = chartMax > 0 ? Math.max(bucket.total > 0 ? 6 : 2, Math.round((bucket.total / chartMax) * 100)) : 2
                    return (
                      <div key={bucket.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5">
                        <span className="sr-only">
                          {formatDate(bucket.key)}: {formatCurrency(bucket.total)} en{" "}
                          {pluralize(bucket.count, "venta", "ventas")}
                        </span>
                        <div
                          className="flex w-full max-w-10 items-end justify-center"
                          style={{ height: "100%" }}
                          title={`${formatDate(bucket.key)} · ${formatCurrency(bucket.total)} · ${pluralize(bucket.count, "venta", "ventas")}`}
                        >
                          <div
                            className={cn(
                              "w-full rounded-t-md transition-[height]",
                              bucket.total > 0
                                ? bucket.isToday
                                  ? "bg-primary"
                                  : "bg-primary/45"
                                : "bg-panel-2"
                            )}
                            style={{ height: `${height}%` }}
                          />
                        </div>
                        <span
                          className={cn(
                            "text-[10px] tabular-nums",
                            bucket.isToday ? "font-semibold text-primary" : "text-muted-foreground"
                          )}
                        >
                          {bucket.label}
                        </span>
                      </div>
                    )
                  })}
                </div>
                <p className="mt-3 text-[11px] text-muted-foreground">
                  Máximo del periodo: <span className="tabular-nums">{formatCurrency(chartMax)}</span>
                </p>
              </CardContent>
            </Card>

            {/* Medios de pago */}
            <Card className="min-w-0 gap-4 py-4 shadow-none">
              <CardHeader className="gap-1 px-4">
                <CardTitle className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                  <CreditCard className="size-3.5" aria-hidden />
                  Medios de pago
                </CardTitle>
                <CardDescription className="text-xs">{periodLabel}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3.5 px-4">
                {paymentBreakdown.map((entry) => (
                  <div key={entry.method} className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <PaymentBadge method={entry.method} />
                      <span className="text-xs font-semibold whitespace-nowrap text-foreground tabular-nums">
                        {formatCurrency(entry.amount)}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-panel-2" aria-hidden>
                      <div className="h-full rounded-full bg-primary/70" style={{ width: `${entry.share}%` }} />
                    </div>
                    <p className="text-[11px] text-muted-foreground tabular-nums">
                      {pluralize(entry.count, "venta", "ventas")} · {entry.share}% de los ingresos
                    </p>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>

          {/* Productos más vendidos */}
          <Card className="min-w-0 gap-4 py-4 shadow-none">
            <CardHeader className="gap-1 px-4">
              <CardTitle className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                <Package className="size-3.5" aria-hidden />
                Productos con más ingresos
              </CardTitle>
              <CardDescription className="text-xs">
                Top 5 del periodo según el valor vendido (cantidad × precio de lista).
              </CardDescription>
            </CardHeader>
            <CardContent className="px-4">
              {topProducts.length === 0 ? (
                <EmptyState
                  icon={Package}
                  title="Sin ventas en el periodo"
                  description="Cambia el periodo o registra una nueva venta para ver el ranking de productos."
                  className="py-8 md:py-10"
                />
              ) : (
                <ol className="flex flex-col gap-3.5">
                  {topProducts.map((product, index) => (
                    <li key={product.productId} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="grid size-6 shrink-0 place-items-center rounded-md bg-panel-2 text-[11px] font-semibold text-muted-foreground tabular-nums">
                            {index + 1}
                          </span>
                          <div className="min-w-0">
                            <Link
                              href={`/products/${product.productId}`}
                              className="block text-sm font-medium text-foreground hover:text-primary hover:underline underline-offset-4"
                            >
                              {product.name}
                            </Link>
                            <p className="text-[11px] text-muted-foreground tabular-nums">
                              {formatQuantity(product.quantity, product.unit)} vendidos en{" "}
                              {pluralize(product.count, "venta", "ventas")}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 text-sm font-semibold whitespace-nowrap text-foreground tabular-nums">
                          {formatCurrency(product.revenue)}
                        </span>
                      </div>
                      <div className="ml-[34px] h-1.5 overflow-hidden rounded-full bg-panel-2" aria-hidden>
                        <div
                          className="h-full rounded-full bg-primary/70"
                          style={{ width: `${topMax > 0 ? Math.max(4, Math.round((product.revenue / topMax) * 100)) : 0}%` }}
                        />
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}
