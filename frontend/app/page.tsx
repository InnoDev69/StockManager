"use client";

import Link from "next/link";
import {
  ArrowRightIcon,
  BarChart3Icon,
  BoxesIcon,
  CircleCheckIcon,
  HandCoinsIcon,
  PackageIcon,
  PackagePlusIcon,
  ReceiptTextIcon,
  ShoppingCartIcon,
  TriangleAlertIcon,
  WalletIcon,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { PaymentMethodBadge } from "@/components/shared/status-badges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatCurrency,
  formatDate,
  formatQuantityShort,
  formatStockDisponible,
  getStockStatus,
  needsStockAlert,
  stockStatusLabel,
  todayDateInput,
} from "@/lib/format";
import { useCustomers, useProducts, useSales } from "@/lib/hooks";
import { getApiErrorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";

const QUICK_ACCESS = [
  {
    title: "Nueva Venta",
    description:
      "Armá el carrito con productos por unidad o por kilo y cobrá en efectivo, transferencia, fiado o mixto.",
    href: "/sales/new",
    icon: ShoppingCartIcon,
    tone: "bg-brand/10 text-brand",
  },
  {
    title: "Nuevo Producto",
    description:
      "Agregá un artículo al inventario con su precio, stock mínimo, unidad de venta y vencimiento.",
    href: "/products/new",
    icon: PackagePlusIcon,
    tone: "bg-primary/15 text-primary",
  },
  {
    title: "Inventario",
    description:
      "Buscá, revisá y editá todos los productos, con stock exacto y código de barras.",
    href: "/products",
    icon: BoxesIcon,
    tone: "bg-success/10 text-success",
  },
  {
    title: "Historial de Ventas",
    description:
      "Consultá las ventas por fecha o producto, abrí el detalle y corregí cantidades.",
    href: "/sales",
    icon: ReceiptTextIcon,
    tone: "bg-warning/10 text-warning",
  },
  {
    title: "Fiados",
    description:
      "Seguí la deuda de cada cliente, sus límites de crédito y registrá pagos.",
    href: "/customers",
    icon: HandCoinsIcon,
    tone: "bg-warning/10 text-warning",
  },
  {
    title: "Reportes",
    description:
      "Revisá el total vendido, el ticket promedio y los productos que más facturan.",
    href: "/metrics",
    icon: BarChart3Icon,
    tone: "bg-brand/10 text-brand",
  },
] as const;

export default function DashboardPage() {
  const today = todayDateInput();
  const {
    data: productsPage,
    isLoading: loadingProducts,
    error: productsError,
  } = useProducts({ limit: 250, sort: "stock", order: "asc" });
  const {
    data: salesPage,
    isLoading: loadingSales,
    error: salesError,
  } = useSales({ from: today, to: today, limit: 100 });
  const {
    data: customersData,
    isLoading: loadingCustomers,
    error: customersError,
  } = useCustomers();

  const products = productsPage?.data ?? [];
  const todaySales = salesPage?.data ?? [];
  const customers = customersData?.data ?? [];

  const totalSalesToday = todaySales.reduce((acc, sale) => acc + sale.total, 0);
  const lowStockProducts = products.filter(needsStockAlert);
  const totalDebt = customers.reduce((acc, customer) => acc + customer.balance, 0);
  const customersWithDebt = customers.filter((customer) => customer.balance > 0).length;
  const recentSales = todaySales.slice(0, 4);

  const error = productsError ?? salesError ?? customersError;
  const kpiLoading = loadingProducts || loadingSales || loadingCustomers;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Dashboard"
        description="Resumen de la jornada: ventas, inventario, alertas de stock y deuda de clientes."
        actions={
          <Link
            href="/sales/new"
            className={cn(buttonVariants({ size: "lg" }), "gap-2 px-3")}
          >
            <ShoppingCartIcon data-icon="inline-start" />
            Nueva venta
          </Link>
        }
      />

      {error ? (
        <Alert variant="destructive" className="border-danger/30 bg-danger/10">
          <TriangleAlertIcon />
          <AlertTitle>No se pudieron cargar los datos</AlertTitle>
          <AlertDescription>{getApiErrorMessage(error)}</AlertDescription>
        </Alert>
      ) : null}

      <section
        aria-label="Indicadores del día"
        className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="Ventas totales de hoy"
          value={
            kpiLoading ? (
              <Skeleton className="h-8 w-36" />
            ) : (
              formatCurrency(totalSalesToday)
            )
          }
          hint={
            kpiLoading
              ? "Cargando ventas…"
              : todaySales.length === 0
                ? "Todavía no se registraron ventas hoy."
                : `${todaySales.length} ${todaySales.length === 1 ? "venta registrada" : "ventas registradas"} hoy.`
          }
          icon={ShoppingCartIcon}
          tone="brand"
        />
        <StatCard
          label="Productos en inventario"
          value={
            kpiLoading ? (
              <Skeleton className="h-8 w-20" />
            ) : (
              productsPage?.total ?? products.length
            )
          }
          hint="Artículos cargados en el catálogo."
          icon={PackageIcon}
          tone="accent"
        />
        <StatCard
          label="Stock bajo"
          value={
            kpiLoading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              lowStockProducts.length
            )
          }
          hint="Productos en o por debajo del mínimo."
          icon={TriangleAlertIcon}
          tone={lowStockProducts.length > 0 ? "warning" : "success"}
        />
        <StatCard
          label="Deuda total"
          value={
            kpiLoading ? (
              <Skeleton className="h-8 w-36" />
            ) : (
              formatCurrency(totalDebt)
            )
          }
          hint={`${customersWithDebt} ${customersWithDebt === 1 ? "cliente con saldo pendiente" : "clientes con saldo pendiente"}.`}
          icon={WalletIcon}
          tone="success"
        />
      </section>

      <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
          <CardHeader className="flex-row items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
            <div className="min-w-0">
              <CardTitle className="text-base font-semibold text-foreground">
                Alertas de stock bajo
              </CardTitle>
              <CardDescription className="mt-0.5 text-sm text-muted-foreground">
                Productos que necesitan reposición.
              </CardDescription>
            </div>
            <Link
              href="/inventory"
              className="inline-flex shrink-0 items-center gap-1 rounded-sm text-sm font-medium text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              Ver stock
              <ArrowRightIcon className="size-4" aria-hidden />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {loadingProducts ? (
              <div className="flex flex-col gap-3 p-4 sm:p-5">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <Skeleton className="h-4 w-40" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                    <Skeleton className="h-6 w-24" />
                  </div>
                ))}
              </div>
            ) : lowStockProducts.length === 0 ? (
              <div className="flex items-center gap-3 p-4 text-sm text-muted-foreground sm:p-5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-success/10 text-success">
                  <CircleCheckIcon className="size-4" aria-hidden />
                </span>
                <p className="text-pretty">
                  Todo en orden. No hay productos con stock bajo ni agotados.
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
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <span
                            className={cn(
                              "flex size-9 shrink-0 items-center justify-center rounded-lg",
                              isOut
                                ? "bg-danger/10 text-danger"
                                : "bg-warning/10 text-warning",
                            )}
                          >
                            <TriangleAlertIcon className="size-4" aria-hidden />
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-pretty text-foreground">
                              {product.name}
                            </p>
                            <p className="mt-0.5 text-sm text-muted-foreground">
                              Mínimo:{" "}
                              <span className="tabular-nums">
                                {formatQuantityShort(
                                  product.min_stock,
                                  product.sale_unit,
                                )}
                              </span>
                            </p>
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                          <span
                            className={cn(
                              "text-sm font-medium tabular-nums",
                              isOut ? "text-danger" : "text-warning",
                            )}
                          >
                            {formatStockDisponible(
                              product.stock,
                              product.sale_unit,
                            )}
                          </span>
                          <span
                            className={cn(
                              "text-xs font-medium",
                              isOut ? "text-danger" : "text-warning",
                            )}
                          >
                            {stockStatusLabel(status)}
                          </span>
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
          <CardHeader className="flex-row items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
            <div className="min-w-0">
              <CardTitle className="text-base font-semibold text-foreground">
                Últimas ventas de hoy
              </CardTitle>
              <CardDescription className="mt-0.5 text-sm text-muted-foreground">
                Movimientos más recientes del día.
              </CardDescription>
            </div>
            <Link
              href="/sales"
              className="inline-flex shrink-0 items-center gap-1 rounded-sm text-sm font-medium text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              Ver todas
              <ArrowRightIcon className="size-4" aria-hidden />
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {loadingSales ? (
              <div className="flex flex-col gap-3 p-4 sm:p-5">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3 w-24" />
                    </div>
                    <Skeleton className="h-4 w-20" />
                  </div>
                ))}
              </div>
            ) : recentSales.length === 0 ? (
              <div className="p-4 sm:p-5">
                <p className="text-sm text-pretty text-muted-foreground">
                  Todavía no hay ventas registradas hoy. Podés crear la primera
                  desde Nueva venta.
                </p>
                <Link
                  href="/sales/new"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "mt-3 border-line-strong bg-glass",
                  )}
                >
                  Registrar una venta
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {recentSales.map((sale) => (
                  <li
                    key={sale.id}
                    className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 sm:px-5"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-foreground">
                          Venta #{sale.id}
                        </span>
                        <PaymentMethodBadge method={sale.payment_method} />
                      </div>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {formatDate(sale.date, true)}
                        {sale.customer_name ? ` · ${sale.customer_name}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold text-foreground tabular-nums">
                      {formatCurrency(sale.total)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <section aria-labelledby="acceso-rapido-title" className="min-w-0">
        <div className="mb-3">
          <h2
            id="acceso-rapido-title"
            className="text-base font-semibold tracking-tight text-foreground"
          >
            Acceso Rápido
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Atajos a las tareas frecuentes del punto de venta.
          </p>
        </div>
        <div className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {QUICK_ACCESS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="block h-full min-w-0 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Card className="h-full min-w-0 gap-0 border border-border bg-card py-0 ring-0 transition-colors hover:bg-panel/60">
                  <CardHeader className="flex flex-col gap-3 p-4">
                    <span
                      className={cn(
                        "flex size-10 shrink-0 items-center justify-center rounded-lg",
                        item.tone,
                      )}
                    >
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0">
                      <CardTitle className="text-base leading-snug font-semibold text-balance whitespace-normal text-foreground">
                        {item.title}
                      </CardTitle>
                      <CardDescription className="mt-1 text-sm leading-relaxed text-pretty whitespace-normal text-muted-foreground">
                        {item.description}
                      </CardDescription>
                    </div>
                  </CardHeader>
                </Card>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
