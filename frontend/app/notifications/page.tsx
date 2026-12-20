"use client";

import Link from "next/link";
import {
  ArrowRightIcon,
  BellRingIcon,
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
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
  formatQuantityShort,
  formatStockDisponible,
  getStockStatus,
  needsStockAlert,
} from "@/lib/format";
import { useProducts } from "@/lib/hooks";
import { cn } from "@/lib/utils";

export default function NotificationsPage() {
  const {
    data: productsPage,
    isLoading,
    error,
  } = useProducts({ limit: 250, sort: "stock", order: "asc" });
  const products = productsPage?.data ?? [];

  const alerts = products
    .filter(needsStockAlert)
    .sort((a, b) => {
      const aOut = getStockStatus(a) === "out" ? 0 : 1;
      const bOut = getStockStatus(b) === "out" ? 0 : 1;
      if (aOut !== bOut) return aOut - bOut;
      return a.stock - b.stock;
    });

  return (
    <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-5">
      <PageHeader
        title="Notificaciones"
        description="Alertas automáticas de inventario generadas a partir del stock actual de cada producto."
      />

      <Alert className="border-brand/25 bg-brand/10 text-brand">
        <InfoIcon />
        <AlertTitle>Alertas automáticas</AlertTitle>
        <AlertDescription className="text-muted-foreground">
          Un producto genera una alerta cuando su stock llega al mínimo
          configurado o queda en cero. Al reponerlo, la alerta desaparece.
        </AlertDescription>
      </Alert>

      {error ? (
        <Alert variant="destructive" className="border-danger/30 bg-danger/10">
          <TriangleAlertIcon />
          <AlertTitle>No se pudieron cargar las notificaciones</AlertTitle>
          <AlertDescription>{getApiErrorMessage(error)}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-foreground">
              Alertas de stock
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {alerts.length === 0
                ? "Sin alertas pendientes."
                : `${alerts.length} ${alerts.length === 1 ? "producto requiere" : "productos requieren"} reposición.`}
            </p>
          </div>
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning">
            <BellRingIcon className="size-4" aria-hidden />
          </span>
        </div>

        {isLoading ? (
          <div className="flex flex-col gap-4 p-4 sm:p-5">
            {[0, 1, 2].map((index) => (
              <div key={index} className="flex items-start gap-3">
                <Skeleton className="size-9 shrink-0 rounded-lg" />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <Skeleton className="h-4 w-48" />
                  <Skeleton className="h-3 w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : alerts.length === 0 ? (
          <Empty className="border-0 py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <CircleCheckIcon />
              </EmptyMedia>
              <EmptyTitle>No hay notificaciones pendientes</EmptyTitle>
              <EmptyDescription>
                Todos los productos tienen stock suficiente según su mínimo
                configurado.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="divide-y divide-border">
            {alerts.map((product) => {
              const status = getStockStatus(product);
              const isOut = status === "out";
              return (
                <li
                  key={product.id}
                  className="flex min-w-0 flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:justify-between sm:px-5"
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
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-pretty text-foreground">
                          {isOut ? "Producto sin stock" : "Stock bajo"}:{" "}
                          {product.name}
                        </p>
                        <StockStatusBadge product={product} />
                      </div>
                      <p className="mt-1 text-sm text-pretty text-muted-foreground">
                        Stock actual:{" "}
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
                        · Stock mínimo:{" "}
                        <span className="tabular-nums">
                          {formatQuantityShort(
                            product.min_stock,
                            product.sale_unit,
                          )}
                        </span>
                        . Reponé existencias para evitar quiebres de stock.
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 sm:pl-3">
                    <Link
                      href={`/products/${product.id}`}
                      className={cn(
                        buttonVariants({ variant: "outline", size: "sm" }),
                        "h-8 gap-1.5 border-line-strong bg-glass whitespace-nowrap",
                      )}
                    >
                      Ver producto
                      <ArrowRightIcon data-icon="inline-end" />
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {alerts.length > 0 ? (
        <div className="flex justify-end">
          <Link
            href="/inventory"
            className={cn(
              buttonVariants({ variant: "outline", size: "lg" }),
              "h-9 gap-2 border-line-strong bg-glass px-3",
            )}
          >
            <TriangleAlertIcon data-icon="inline-start" />
            Ver resumen de stock
          </Link>
        </div>
      ) : null}
    </div>
  );
}
