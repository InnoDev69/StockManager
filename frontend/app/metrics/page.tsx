"use client";

import Link from "next/link";
import {
  ArrowRightIcon,
  BarChart3Icon,
  CircleCheckIcon,
  CircleDollarSignIcon,
  PackageIcon,
  ReceiptTextIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import {
  DailySalesChart,
  type DailySalesPoint,
} from "@/components/metrics/daily-sales-chart";
import { StatCard } from "@/components/shared/stat-card";
import {
  PaymentMethodBadge,
  StockStatusBadge,
} from "@/components/shared/status-badges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { getApiErrorMessage } from "@/lib/api";
import {
  formatCurrency,
  formatDate,
  formatQuantity,
  formatQuantityShort,
  formatStockDisponible,
  getStockStatus,
  needsStockAlert,
  round2,
  round3,
  toDateInputValue,
} from "@/lib/format";
import { useProducts, useSales } from "@/lib/hooks";
import type { PaymentMethod, SaleUnit } from "@/lib/types";
import { cn } from "@/lib/utils";

const METHOD_BAR: Record<PaymentMethod, string> = {
  Efectivo: "bg-success",
  Transferencia: "bg-brand",
  Fiado: "bg-warning",
  Mixto: "bg-primary",
};

const DAILY_CHART_DAYS = 7;

interface ProductAggregate {
  itemId: number;
  name: string;
  unit: SaleUnit;
  quantity: number;
  revenue: number;
  timesSold: number;
}

interface KgValuationRow {
  id: number;
  name: string;
  stock: number;
  price: number;
  value: number;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

export default function MetricsPage() {
  const {
    data: salesPage,
    isLoading: loadingSales,
    error: salesError,
  } = useSales({ limit: 100 });
  const { data: productsPage, isLoading: loadingProducts } = useProducts({
    limit: 250,
  });

  const sales = salesPage?.data ?? [];
  const products = productsPage?.data ?? [];
  const isLoading = loadingSales || loadingProducts;

  const totalRevenue = round2(sales.reduce((acc, sale) => acc + sale.total, 0));
  const averageTicket = sales.length > 0 ? round2(totalRevenue / sales.length) : 0;

  const salesByDay = new Map<string, { total: number; count: number }>();
  for (const sale of sales) {
    const key = sale.date.slice(0, 10);
    const current = salesByDay.get(key) ?? { total: 0, count: 0 };
    current.total = round2(current.total + sale.total);
    current.count += 1;
    salesByDay.set(key, current);
  }
  const today = new Date();
  const dailySeries: DailySalesPoint[] = Array.from(
    { length: DAILY_CHART_DAYS },
    (_, index) => {
      const date = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - (DAILY_CHART_DAYS - 1 - index),
      );
      const key = toDateInputValue(date);
      const day = salesByDay.get(key) ?? { total: 0, count: 0 };
      return {
        key,
        label: `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}`,
        fullLabel: formatDate(key),
        total: day.total,
        count: day.count,
      };
    },
  );
  const periodTotal = round2(dailySeries.reduce((acc, day) => acc + day.total, 0));
  const hasDailySales = dailySeries.some((day) => day.total > 0);

  let inventoryValue = 0;
  let unitValue = 0;
  let kgValue = 0;
  let kgStock = 0;
  let unitCount = 0;
  let kgCount = 0;
  const kgValuation: KgValuationRow[] = [];
  for (const product of products) {
    const stock =
      product.sale_unit === "kg"
        ? round3(product.stock)
        : Math.trunc(product.stock);
    const value = round2(stock * product.price);
    inventoryValue = round2(inventoryValue + value);
    if (product.sale_unit === "kg") {
      kgValue = round2(kgValue + value);
      kgStock = round3(kgStock + stock);
      kgCount += 1;
      kgValuation.push({
        id: product.id,
        name: product.name,
        stock,
        price: product.price,
        value,
      });
    } else {
      unitValue = round2(unitValue + value);
      unitCount += 1;
    }
  }
  kgValuation.sort((a, b) => b.value - a.value);

  const lowStockProducts = products
    .filter(needsStockAlert)
    .sort((a, b) => {
      const aOut = getStockStatus(a) === "out" ? 0 : 1;
      const bOut = getStockStatus(b) === "out" ? 0 : 1;
      if (aOut !== bOut) return aOut - bOut;
      return a.stock - b.stock;
    });

  const productMap = new Map<number, ProductAggregate>();
  for (const sale of sales) {
    for (const item of sale.products) {
      const current = productMap.get(item.item_id) ?? {
        itemId: item.item_id,
        name: item.name,
        unit: item.sale_unit,
        quantity: 0,
        revenue: 0,
        timesSold: 0,
      };
      current.quantity = round3(current.quantity + item.quantity);
      current.revenue = round2(current.revenue + item.subtotal);
      current.timesSold += 1;
      productMap.set(item.item_id, current);
    }
  }
  const topProducts = [...productMap.values()]
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  const methodTotals = new Map<PaymentMethod, { count: number; total: number }>();
  for (const sale of sales) {
    const current = methodTotals.get(sale.payment_method) ?? {
      count: 0,
      total: 0,
    };
    current.count += 1;
    current.total = round2(current.total + sale.total);
    methodTotals.set(sale.payment_method, current);
  }
  const methodRows = (
    ["Efectivo", "Transferencia", "Fiado", "Mixto"] as PaymentMethod[]
  ).map((method) => ({
    method,
    ...(methodTotals.get(method) ?? { count: 0, total: 0 }),
  }));

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <PageHeader
        title="Reportes"
        description="Resumen de las ventas registradas: facturación diaria, ticket promedio, valorización del stock, productos destacados y medios de pago."
      />

      {salesError ? (
        <Alert variant="destructive" className="border-danger/30 bg-danger/10">
          <TriangleAlertIcon />
          <AlertTitle>No se pudieron calcular los reportes</AlertTitle>
          <AlertDescription>{getApiErrorMessage(salesError)}</AlertDescription>
        </Alert>
      ) : null}

      <section
        aria-label="Indicadores de ventas"
        className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="Facturación total"
          value={
            isLoading ? <Skeleton className="h-8 w-36" /> : formatCurrency(totalRevenue)
          }
          hint={`${sales.length} ${sales.length === 1 ? "venta registrada" : "ventas registradas"} en el período.`}
          icon={CircleDollarSignIcon}
          tone="brand"
        />
        <StatCard
          label="Ticket promedio"
          value={
            isLoading ? (
              <Skeleton className="h-8 w-32" />
            ) : (
              formatCurrency(averageTicket)
            )
          }
          hint="Facturación dividida por cantidad de ventas."
          icon={TrendingUpIcon}
          tone="accent"
        />
        <StatCard
          label="Valorización de stock"
          value={
            isLoading ? (
              <Skeleton className="h-8 w-36" />
            ) : (
              formatCurrency(inventoryValue)
            )
          }
          hint="Stock actual valuado a precio de venta."
          icon={PackageIcon}
          tone="success"
        />
        <StatCard
          label="Stock bajo"
          value={
            isLoading ? <Skeleton className="h-8 w-16" /> : lowStockProducts.length
          }
          hint="Productos en o por debajo del mínimo."
          icon={TriangleAlertIcon}
          tone={lowStockProducts.length > 0 ? "warning" : "success"}
        />
      </section>

      <Card className="min-w-0 gap-0 overflow-hidden border border-border bg-card py-0 ring-0">
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-4 gap-y-2 border-b border-border px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-start gap-2">
            <BarChart3Icon className="mt-1 size-4 shrink-0 text-brand" aria-hidden />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-foreground">
                Ventas por día
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Facturación diaria de los últimos {DAILY_CHART_DAYS} días.
              </p>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs text-muted-foreground">Total del período</p>
            {loadingSales ? (
              <Skeleton className="mt-1 ml-auto h-6 w-28" />
            ) : (
              <p className="text-base font-semibold text-foreground tabular-nums">
                {formatCurrency(periodTotal)}
              </p>
            )}
          </div>
        </div>
        <div className="min-w-0 p-4 sm:p-5">
          {loadingSales ? (
            <Skeleton className="h-[260px] w-full" />
          ) : hasDailySales ? (
            <>
              <DailySalesChart data={dailySeries} />
              <ul className="sr-only">
                {dailySeries.map((day) => (
                  <li key={day.key}>
                    {day.fullLabel}: {formatCurrency(day.total)}, {day.count}{" "}
                    {day.count === 1 ? "venta" : "ventas"}.
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <Empty className="border-0 py-8">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <BarChart3Icon />
                </EmptyMedia>
                <EmptyTitle>Sin ventas en los últimos días</EmptyTitle>
                <EmptyDescription>
                  Cuando registres ventas, acá vas a ver la facturación diaria de
                  la última semana.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </div>
      </Card>

      <div className="grid min-w-0 gap-4 xl:grid-cols-2">
        <Card className="min-w-0 gap-0 overflow-hidden border border-border bg-card py-0 ring-0">
          <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
            <div className="flex min-w-0 items-start gap-2">
              <TriangleAlertIcon
                className="mt-1 size-4 shrink-0 text-warning"
                aria-hidden
              />
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-foreground">
                  Resumen de stock bajo
                </h2>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {loadingProducts
                    ? "Revisando inventario…"
                    : lowStockProducts.length === 0
                      ? "Todos los productos tienen stock suficiente."
                      : `${lowStockProducts.length} ${lowStockProducts.length === 1 ? "producto requiere" : "productos requieren"} reposición.`}
                </p>
              </div>
            </div>
            <Link
              href="/notifications"
              className="inline-flex shrink-0 items-center gap-1 rounded-sm text-sm font-medium text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              Ver alertas
              <ArrowRightIcon className="size-4" aria-hidden />
            </Link>
          </div>
          {loadingProducts ? (
            <div className="flex flex-col gap-3 p-4 sm:p-5">
              {[0, 1, 2].map((index) => (
                <Skeleton key={index} className="h-9 w-full" />
              ))}
            </div>
          ) : lowStockProducts.length === 0 ? (
            <div className="flex items-center gap-3 p-4 text-sm text-muted-foreground sm:p-5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-success/10 text-success">
                <CircleCheckIcon className="size-4" aria-hidden />
              </span>
              <p className="text-pretty">
                No hay productos con stock bajo ni agotados en este momento.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-border">
              {lowStockProducts.slice(0, 5).map((product) => {
                const status = getStockStatus(product);
                const isOut = status === "out";
                return (
                  <li key={product.id}>
                    <Link
                      href={`/products/${product.id}`}
                      className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 transition-colors outline-none hover:bg-glass focus-visible:bg-glass sm:px-5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-medium text-pretty text-foreground">
                            {product.name}
                          </p>
                          <StockStatusBadge product={product} />
                        </div>
                        <p className="mt-1 text-sm text-muted-foreground">
                          Mínimo:{" "}
                          <span className="tabular-nums">
                            {formatQuantityShort(product.min_stock, product.sale_unit)}
                          </span>
                        </p>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 text-sm font-medium tabular-nums",
                          isOut ? "text-danger" : "text-warning",
                        )}
                      >
                        {formatStockDisponible(product.stock, product.sale_unit)}
                      </span>
                    </Link>
                  </li>
                );
              })}
              {lowStockProducts.length > 5 ? (
                <li className="px-4 py-2.5 text-sm text-muted-foreground sm:px-5">
                  y {lowStockProducts.length - 5} más en Notificaciones.
                </li>
              ) : null}
            </ul>
          )}
        </Card>

        <Card className="min-w-0 gap-0 overflow-hidden border border-border bg-card py-0 ring-0">
          <div className="border-b border-border px-4 py-3.5 sm:px-5">
            <h2 className="text-base font-semibold text-foreground">
              Valorización de stock
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Cantidades exactas: los productos por kilogramo conservan sus
              decimales.
            </p>
          </div>
          {loadingProducts ? (
            <div className="flex flex-col gap-3 p-4 sm:p-5">
              <Skeleton className="h-8 w-40" />
              <Skeleton className="h-16 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : (
            <div className="flex flex-col gap-4 p-4 sm:p-5">
              <div className="grid min-w-0 gap-3 sm:grid-cols-2">
                <div className="min-w-0 rounded-lg border border-border bg-glass px-3 py-2.5">
                  <p className="text-xs text-muted-foreground">
                    Productos por unidad
                  </p>
                  <p className="mt-1 text-base font-semibold text-foreground tabular-nums">
                    {formatCurrency(unitValue)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {unitCount} {unitCount === 1 ? "producto" : "productos"} ·{" "}
                    {formatQuantity(products.filter((p) => p.sale_unit === "unit").reduce((acc, p) => acc + Math.trunc(p.stock), 0), "unit")}
                  </p>
                </div>
                <div className="min-w-0 rounded-lg border border-border bg-glass px-3 py-2.5">
                  <p className="text-xs text-muted-foreground">
                    Productos por kilogramo
                  </p>
                  <p className="mt-1 text-base font-semibold text-foreground tabular-nums">
                    {formatCurrency(kgValue)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    {kgCount} {kgCount === 1 ? "producto" : "productos"} ·{" "}
                    {formatQuantity(kgStock, "kg")}
                  </p>
                </div>
              </div>

              {kgValuation.length === 0 ? (
                <p className="text-sm text-pretty text-muted-foreground">
                  No hay productos vendidos por kilogramo en el inventario.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-border">
                  <Table className="min-w-[420px]">
                    <TableHeader className="bg-panel">
                      <TableRow className="border-border hover:bg-transparent">
                        <TableHead className="py-2.5 pl-3 text-muted-foreground">
                          Producto por kg
                        </TableHead>
                        <TableHead className="py-2.5 text-right text-muted-foreground">
                          Stock exacto
                        </TableHead>
                        <TableHead className="py-2.5 pr-3 text-right text-muted-foreground">
                          Valor
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {kgValuation.map((row) => (
                        <TableRow key={row.id} className="border-border hover:bg-glass">
                          <TableCell className="py-2.5 pl-3 align-middle text-sm font-medium text-pretty text-foreground">
                            {row.name}
                          </TableCell>
                          <TableCell className="py-2.5 text-right align-middle text-sm text-foreground tabular-nums whitespace-nowrap">
                            {formatQuantity(row.stock, "kg")}
                          </TableCell>
                          <TableCell className="py-2.5 pr-3 text-right align-middle text-sm font-semibold text-foreground tabular-nums whitespace-nowrap">
                            {formatCurrency(row.value)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
              <p className="text-xs text-pretty text-muted-foreground">
                Valor total del inventario:{" "}
                <span className="font-medium text-foreground tabular-nums">
                  {formatCurrency(inventoryValue)}
                </span>{" "}
                ({products.length} {products.length === 1 ? "producto" : "productos"}).
              </p>
            </div>
          )}
        </Card>
      </div>

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card className="min-w-0 gap-0 overflow-hidden border border-border bg-card py-0 ring-0">
          <div className="flex items-center gap-2 border-b border-border px-4 py-3.5 sm:px-5">
            <ReceiptTextIcon className="size-4 text-brand" aria-hidden />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-foreground">
                Productos con más ingresos
              </h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                Ranking por facturación acumulada.
              </p>
            </div>
          </div>
          {loadingSales ? (
            <div className="flex flex-col gap-3 p-4 sm:p-5">
              {[0, 1, 2].map((index) => (
                <Skeleton key={index} className="h-6 w-full" />
              ))}
            </div>
          ) : topProducts.length === 0 ? (
            <Empty className="border-0 py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <BarChart3Icon />
                </EmptyMedia>
                <EmptyTitle>Sin ventas para analizar</EmptyTitle>
                <EmptyDescription>
                  Registrá tu primera venta y acá vas a ver qué productos generan
                  más ingresos.
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="overflow-x-auto">
              <Table className="min-w-[520px]">
                <TableHeader className="bg-panel">
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="py-2.5 pl-4 text-muted-foreground sm:pl-5">
                      Producto
                    </TableHead>
                    <TableHead className="py-2.5 text-right text-muted-foreground">
                      Cantidad vendida
                    </TableHead>
                    <TableHead className="py-2.5 pr-4 text-right text-muted-foreground sm:pr-5">
                      Ingresos
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {topProducts.map((product) => (
                    <TableRow
                      key={product.itemId}
                      className="border-border hover:bg-glass"
                    >
                      <TableCell className="py-3 pl-4 align-middle text-sm font-medium text-pretty text-foreground sm:pl-5">
                        {product.name}
                      </TableCell>
                      <TableCell className="py-3 text-right align-middle text-sm text-foreground tabular-nums whitespace-nowrap">
                        {formatQuantityShort(product.quantity, product.unit)}
                      </TableCell>
                      <TableCell className="py-3 pr-4 text-right align-middle text-sm font-semibold text-foreground tabular-nums whitespace-nowrap sm:pr-5">
                        {formatCurrency(product.revenue)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>

        <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
          <div className="border-b border-border px-4 py-3.5 sm:px-5">
            <h2 className="text-base font-semibold text-foreground">
              Ventas por método de pago
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Distribución de la facturación según cómo se cobró.
            </p>
          </div>
          <div className="flex flex-col gap-4 p-4 sm:p-5">
            {loadingSales ? (
              <>
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-9 w-full" />
              </>
            ) : sales.length === 0 ? (
              <p className="text-sm text-pretty text-muted-foreground">
                Todavía no hay ventas registradas para calcular la distribución
                por método de pago.
              </p>
            ) : (
              methodRows.map((row) => {
                const pct =
                  totalRevenue > 0
                    ? Math.round((row.total / totalRevenue) * 100)
                    : 0;
                return (
                  <div key={row.method} className="flex min-w-0 flex-col gap-1.5">
                    <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <PaymentMethodBadge method={row.method} />
                        <span className="text-sm text-muted-foreground">
                          {row.count} {row.count === 1 ? "venta" : "ventas"}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 text-sm">
                        <span className="font-semibold text-foreground tabular-nums">
                          {formatCurrency(row.total)}
                        </span>
                        <span className="w-10 text-right text-muted-foreground tabular-nums">
                          {pct}%
                        </span>
                      </div>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-panel">
                      <div
                        className={cn("h-full rounded-full", METHOD_BAR[row.method])}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
