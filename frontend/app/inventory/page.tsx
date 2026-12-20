"use client";

import Link from "next/link";
import {
  BoxesIcon,
  CircleCheckIcon,
  CircleDollarSignIcon,
  PackageIcon,
  PackageXIcon,
  PencilIcon,
  PlusIcon,
  ScanBarcodeIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { StockStatusBadge } from "@/components/shared/status-badges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { getApiErrorMessage } from "@/lib/api";
import {
  formatCurrency,
  formatQuantityShort,
  formatStockDisponible,
  getStockStatus,
  needsStockAlert,
  round2,
} from "@/lib/format";
import { useProducts } from "@/lib/hooks";
import { cn } from "@/lib/utils";

export default function InventoryPage() {
  const {
    data: productsPage,
    isLoading,
    error,
  } = useProducts({ limit: 250, sort: "stock", order: "asc" });
  const products = productsPage?.data ?? [];

  const inventoryValue = round2(
    products.reduce((acc, product) => acc + product.stock * product.price, 0),
  );
  const alertProducts = products
    .filter(needsStockAlert)
    .sort((a, b) => {
      const aOut = getStockStatus(a) === "out" ? 0 : 1;
      const bOut = getStockStatus(b) === "out" ? 0 : 1;
      if (aOut !== bOut) return aOut - bOut;
      return a.stock - b.stock;
    });
  const lowCount = products.filter(
    (product) => getStockStatus(product) === "low",
  ).length;
  const outCount = products.filter(
    (product) => getStockStatus(product) === "out",
  ).length;
  const unitProducts = products.filter((p) => p.sale_unit === "unit").length;
  const kgProducts = products.filter((p) => p.sale_unit === "kg").length;

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <PageHeader
        title="Stock"
        description="Control de existencias, valorización del inventario y productos que necesitan reposición."
        actions={
          <>
            <Link
              href="/inventory/stock_scan"
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "h-9 gap-2 border-line-strong bg-glass px-3",
              )}
            >
              <ScanBarcodeIcon data-icon="inline-start" />
              Escaneo de stock
            </Link>
            <Link
              href="/products/new"
              className={cn(buttonVariants({ size: "lg" }), "h-9 gap-2 px-3")}
            >
              <PlusIcon data-icon="inline-start" />
              Nuevo producto
            </Link>
          </>
        }
      />

      {error ? (
        <Alert variant="destructive" className="border-danger/30 bg-danger/10">
          <TriangleAlertIcon />
          <AlertTitle>No se pudo cargar el stock</AlertTitle>
          <AlertDescription>{getApiErrorMessage(error)}</AlertDescription>
        </Alert>
      ) : null}

      <section
        aria-label="Indicadores de stock"
        className="grid min-w-0 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="Valor del inventario"
          value={
            isLoading ? (
              <Skeleton className="h-8 w-36" />
            ) : (
              formatCurrency(inventoryValue)
            )
          }
          hint="Stock actual multiplicado por el precio de venta."
          icon={CircleDollarSignIcon}
          tone="brand"
        />
        <StatCard
          label="Productos con stock bajo"
          value={isLoading ? <Skeleton className="h-8 w-16" /> : lowCount}
          hint="En o por debajo del stock mínimo."
          icon={TriangleAlertIcon}
          tone={lowCount > 0 ? "warning" : "success"}
        />
        <StatCard
          label="Productos sin stock"
          value={isLoading ? <Skeleton className="h-8 w-16" /> : outCount}
          hint="No disponibles para la venta."
          icon={PackageXIcon}
          tone={outCount > 0 ? "danger" : "success"}
        />
        <StatCard
          label="Productos totales"
          value={isLoading ? <Skeleton className="h-8 w-16" /> : products.length}
          hint={`${unitProducts} por unidad · ${kgProducts} por kilogramo.`}
          icon={PackageIcon}
          tone="accent"
        />
      </section>

      <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
        <div className="flex flex-row items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-foreground">
              Productos a reponer
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Ordenados por urgencia: primero los agotados y luego los de menor
              stock.
            </p>
          </div>
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning">
            <BoxesIcon className="size-4" aria-hidden />
          </span>
        </div>

        {isLoading ? (
          <div className="flex flex-col gap-3 p-4 sm:p-5">
            {[0, 1, 2].map((index) => (
              <div key={index} className="flex items-center justify-between gap-4">
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-56" />
                </div>
                <Skeleton className="h-8 w-24" />
              </div>
            ))}
          </div>
        ) : alertProducts.length === 0 ? (
          <Empty className="border-0 py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <CircleCheckIcon />
              </EmptyMedia>
              <EmptyTitle>Todo el stock está en orden</EmptyTitle>
              <EmptyDescription>
                Ningún producto está en o por debajo de su stock mínimo.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="divide-y divide-border">
            {alertProducts.map((product) => {
              const isOut = getStockStatus(product) === "out";
              return (
                <li
                  key={product.id}
                  className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5"
                >
                  <div className="flex min-w-0 flex-1 items-start gap-3">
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
                        <span className="font-mono text-xs">
                          {product.barcode}
                        </span>{" "}
                        · Stock actual:{" "}
                        <span
                          className={cn(
                            "font-medium tabular-nums",
                            isOut ? "text-danger" : "text-warning",
                          )}
                        >
                          {formatStockDisponible(
                            product.stock,
                            product.sale_unit,
                          )}
                        </span>{" "}
                        · Mínimo:{" "}
                        <span className="tabular-nums">
                          {formatQuantityShort(
                            product.min_stock,
                            product.sale_unit,
                          )}
                        </span>
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StockStatusBadge product={product} />
                    <Link
                      href={`/products/${product.id}/edit`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "h-8 gap-1.5 border-line-strong bg-glass whitespace-nowrap",
                      )}
                    >
                      <PencilIcon data-icon="inline-start" />
                      Editar stock
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
