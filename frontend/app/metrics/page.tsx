"use client";

import {
  BarChart3Icon,
  CircleDollarSignIcon,
  ReceiptTextIcon,
  TrendingUpIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { PaymentMethodBadge } from "@/components/shared/status-badges";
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
  formatQuantityShort,
  needsStockAlert,
  round2,
  round3,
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

interface ProductAggregate {
  itemId: number;
  name: string;
  unit: SaleUnit;
  quantity: number;
  revenue: number;
  timesSold: number;
}

export default function MetricsPage() {
  const {
    data: salesPage,
    isLoading: loadingSales,
    error: salesError,
  } = useSales({ limit: 100 });
  const {
    data: productsPage,
    isLoading: loadingProducts,
  } = useProducts({ limit: 250 });

  const sales = salesPage?.data ?? [];
  const products = productsPage?.data ?? [];
  const isLoading = loadingSales || loadingProducts;

  const totalRevenue = round2(sales.reduce((acc, sale) => acc + sale.total, 0));
  const averageTicket = sales.length > 0 ? round2(totalRevenue / sales.length) : 0;
  const lowStockCount = products.filter(needsStockAlert).length;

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
        description="Resumen de las ventas registradas: facturación, ticket promedio, productos destacados y medios de pago."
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
            isLoading ? (
              <Skeleton className="h-8 w-36" />
            ) : (
              formatCurrency(totalRevenue)
            )
          }
          hint="Suma de todas las ventas registradas."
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
          label="Ventas registradas"
          value={
            isLoading ? <Skeleton className="h-8 w-16" /> : sales.length
          }
          hint="Operaciones incluidas en el reporte."
          icon={ReceiptTextIcon}
          tone="success"
        />
        <StatCard
          label="Stock bajo"
          value={
            isLoading ? <Skeleton className="h-8 w-16" /> : lowStockCount
          }
          hint="Productos para reponer."
          icon={TriangleAlertIcon}
          tone={lowStockCount > 0 ? "warning" : "success"}
        />
      </section>

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card className="min-w-0 gap-0 overflow-hidden border border-border bg-card py-0 ring-0">
          <div className="flex items-center gap-2 border-b border-border px-4 py-3.5 sm:px-5">
            <BarChart3Icon className="size-4 text-brand" aria-hidden />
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
