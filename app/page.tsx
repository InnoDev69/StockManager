"use client"

import Link from "next/link"
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Boxes,
  CalendarDays,
  CircleDollarSign,
  Package,
  PackagePlus,
  Plus,
  ReceiptText,
  ShoppingCart,
  TriangleAlert,
  TrendingUp,
  Wallet,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { EmptyState, KpiCard, PageHeader, PaymentBadge, StockPill } from "@/components/shared"
import { customerDebt, isOutOfStock } from "@/lib/domain"
import { formatCurrency, formatDate, formatDateTime, formatQuantity, pluralize } from "@/lib/format"
import { saleNumberLabel } from "@/lib/domain"
import { useStockly } from "@/lib/store"

const QUICK_ACCESS = [
  {
    href: "/sales/new",
    title: "Nueva Venta",
    description: "Registrar una transacción en el punto de venta",
    icon: ShoppingCart,
  },
  {
    href: "/products/new",
    title: "Nuevo Producto",
    description: "Agregar una referencia al inventario",
    icon: PackagePlus,
  },
  {
    href: "/sales",
    title: "Historial de Ventas",
    description: "Consultar, filtrar y editar ventas registradas",
    icon: ReceiptText,
  },
  {
    href: "/inventory",
    title: "Control de Stock",
    description: "Entradas, salidas y ajustes de inventario",
    icon: Boxes,
  },
  {
    href: "/customers",
    title: "Fiados",
    description: "Clientes, cupos de crédito y abonos",
    icon: BookOpen,
  },
  {
    href: "/metrics",
    title: "Reportes",
    description: "Ingresos por día, productos top y medios de pago",
    icon: BarChart3,
  },
]

export default function DashboardPage() {
  const { products, sales, customers, lowStock, todaySales, todayTotal, debtTotal, state } = useStockly()

  const outOfStock = products.filter(isOutOfStock).length
  const kgProducts = products.filter((product) => product.unit === "kg").length
  const customersWithDebt = customers.filter((customer) => customerDebt(state, customer.id) > 0).length
  const recentSales = [...sales].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 5)

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Dashboard"
        description="Gestiona tu inventario y ventas en tiempo real."
        actions={
          <>
            <span className="inline-flex h-9 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-medium text-muted-foreground">
              <CalendarDays className="size-3.5" aria-hidden />
              Hoy · {formatDate(new Date())}
            </span>
            <Button asChild>
              <Link href="/sales/new">
                <Plus data-icon="inline-start" aria-hidden />
                Nueva venta
              </Link>
            </Button>
          </>
        }
      />

      {/* KPIs del día */}
      <section aria-label="Indicadores del día" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <KpiCard
          label="Ventas de hoy"
          value={formatCurrency(todayTotal)}
          hint={`${pluralize(todaySales.length, "venta registrada", "ventas registradas")} hoy`}
          icon={TrendingUp}
          tone="primary"
        />
        <KpiCard
          label="Productos"
          value={String(products.length)}
          hint={
            outOfStock > 0
              ? `${kgProducts} por kg · ${pluralize(outOfStock, "agotado", "agotados")}`
              : `${kgProducts} por kg · ${products.length - kgProducts} por unidad`
          }
          icon={Package}
          tone="neutral"
        />
        <KpiCard
          label="Stock bajo"
          value={String(lowStock.length)}
          hint={
            lowStock.length > 0
              ? "Requieren reposición inmediata"
              : "Todo el inventario está sobre el mínimo"
          }
          icon={TriangleAlert}
          tone="warning"
        />
        <KpiCard
          label="Deuda total"
          value={formatCurrency(debtTotal)}
          hint={`${pluralize(customersWithDebt, "cliente con saldo pendiente", "clientes con saldo pendiente")}`}
          icon={Wallet}
          tone="info"
        />
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
        {/* Acceso rápido */}
        <section aria-labelledby="acceso-rapido">
          <Card className="h-full gap-4 py-4 shadow-none">
            <CardHeader className="px-4">
              <CardTitle
                id="acceso-rapido"
                className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground"
              >
                Acceso Rápido
              </CardTitle>
            </CardHeader>
            <CardContent className="px-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {QUICK_ACCESS.map((item) => {
                  const Icon = item.icon
                  const isPrimary = item.href === "/sales/new"
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className="group flex items-start gap-3 rounded-lg border border-border bg-panel/60 p-3.5 transition-colors outline-none hover:border-primary/40 hover:bg-panel-2 focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span
                        className={
                          isPrimary
                            ? "grid size-10 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground"
                            : "grid size-10 shrink-0 place-items-center rounded-md bg-brand-soft text-primary ring-1 ring-inset ring-primary/20"
                        }
                      >
                        <Icon className="size-[18px]" aria-hidden />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="flex items-start justify-between gap-2">
                          <span className="text-sm font-semibold text-foreground">{item.title}</span>
                          <ArrowRight
                            className="mt-0.5 size-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                            aria-hidden
                          />
                        </span>
                        <span className="text-pretty text-xs leading-relaxed text-muted-foreground">
                          {item.description}
                        </span>
                      </span>
                    </Link>
                  )
                })}
              </div>
            </CardContent>
          </Card>
        </section>

        {/* Alertas de stock bajo */}
        <section aria-labelledby="alertas-stock">
          <Card className="h-full gap-4 py-4 shadow-none">
            <CardHeader className="px-4">
              <CardTitle
                id="alertas-stock"
                className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground"
              >
                Alertas de stock bajo
              </CardTitle>
              <CardAction>
                <Link
                  href="/inventory"
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline underline-offset-4"
                >
                  Ver stock
                  <ArrowRight className="size-3" aria-hidden />
                </Link>
              </CardAction>
            </CardHeader>
            <CardContent className="px-4">
              {lowStock.length === 0 ? (
                <EmptyState
                  icon={TriangleAlert}
                  title="Sin alertas"
                  description="Todos los productos están por encima de su stock mínimo."
                  className="py-8 md:py-10"
                />
              ) : (
                <ul className="flex flex-col divide-y divide-border">
                  {lowStock.slice(0, 5).map((product) => (
                    <li
                      key={product.id}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="min-w-0">
                        <Link
                          href={`/products/${product.id}`}
                          className="block text-sm font-medium text-foreground hover:text-primary hover:underline underline-offset-4"
                        >
                          {product.name}
                        </Link>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {product.category} · Mínimo {formatQuantity(product.minStock, product.unit)}
                        </p>
                      </div>
                      <StockPill
                        quantity={product.stock}
                        minStock={product.minStock}
                        unit={product.unit}
                      />
                    </li>
                  ))}
                </ul>
              )}
              {lowStock.length > 5 ? (
                <p className="mt-3 text-xs text-muted-foreground">
                  Y {pluralize(lowStock.length - 5, "producto más", "productos más")} con stock bajo.
                </p>
              ) : null}
            </CardContent>
          </Card>
        </section>
      </div>

      {/* Últimas ventas */}
      <section aria-labelledby="ultimas-ventas">
        <Card className="gap-4 py-4 shadow-none">
          <CardHeader className="px-4">
            <CardTitle
              id="ultimas-ventas"
              className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground"
            >
              Últimas ventas
            </CardTitle>
            <CardAction>
              <Link
                href="/sales"
                className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline underline-offset-4"
              >
                Ver historial
                <ArrowRight className="size-3" aria-hidden />
              </Link>
            </CardAction>
          </CardHeader>
          <CardContent className="px-4">
            {recentSales.length === 0 ? (
              <EmptyState
                icon={CircleDollarSign}
                title="Aún no hay ventas"
                description="Registra tu primera venta desde el punto de venta para verla aquí."
                action={
                  <Button asChild>
                    <Link href="/sales/new">Ir a Nueva venta</Link>
                  </Button>
                }
              />
            ) : (
              <div className="scrollbar-thin overflow-x-auto">
                <Table className="min-w-[640px]">
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="pl-0 text-xs text-muted-foreground">Venta</TableHead>
                      <TableHead className="text-xs text-muted-foreground">Fecha</TableHead>
                      <TableHead className="text-xs text-muted-foreground">Productos</TableHead>
                      <TableHead className="text-xs text-muted-foreground">Método</TableHead>
                      <TableHead className="pr-0 text-right text-xs text-muted-foreground">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {recentSales.map((sale) => (
                      <TableRow key={sale.id}>
                        <TableCell className="pl-0 font-mono text-xs font-medium text-foreground">
                          <Link
                            href={`/sales?venta=${sale.id}`}
                            className="hover:text-primary hover:underline underline-offset-4"
                          >
                            {saleNumberLabel(sale.number)}
                          </Link>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                          {formatDateTime(sale.date)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                          {pluralize(sale.items.length, "producto", "productos")}
                        </TableCell>
                        <TableCell>
                          <PaymentBadge method={sale.paymentMethod} />
                        </TableCell>
                        <TableCell className="pr-0 text-right font-semibold text-foreground tabular-nums">
                          {formatCurrency(sale.total)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </section>
    </div>
  )
}
