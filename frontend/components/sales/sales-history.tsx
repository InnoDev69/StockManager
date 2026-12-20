"use client";

import { useDeferredValue, useState } from "react";
import Link from "next/link";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  EyeIcon,
  PencilIcon,
  ReceiptTextIcon,
  RotateCcwIcon,
  SearchIcon,
  SearchXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { SaleDetailDialog } from "@/components/sales/sale-detail-dialog";
import { DatePickerField } from "@/components/shared/date-picker-field";
import { PaymentMethodBadge } from "@/components/shared/status-badges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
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
  formatQuantityShort,
  validateDateRange,
} from "@/lib/format";
import { useSales } from "@/lib/hooks";
import type { Sale } from "@/lib/types";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 10;

export function SalesHistory() {
  const [productFilter, setProductFilter] = useState("");
  const deferredProduct = useDeferredValue(productFilter);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [detailSale, setDetailSale] = useState<Sale | null>(null);

  const rangeError = validateDateRange(fromDate, toDate);
  const { data, isLoading, error } = useSales(
    rangeError
      ? null
      : {
          from: fromDate || undefined,
          to: toDate || undefined,
          product: deferredProduct.trim() || undefined,
          page,
          limit: PAGE_SIZE,
        },
  );

  const sales = data?.data ?? [];
  const total = data?.total ?? 0;
  const pages = data?.pages ?? 1;
  const showingFrom = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const showingTo = Math.min(total, page * PAGE_SIZE);

  const hasFilters =
    productFilter.trim() !== "" || fromDate !== "" || toDate !== "";
  const initialLoading = isLoading && !data && !rangeError;

  function clearFilters() {
    setProductFilter("");
    setFromDate("");
    setToDate("");
    setPage(1);
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Card className="min-w-0 border border-border bg-card p-3 ring-0 sm:p-4">
        <div className="grid min-w-0 gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_200px_200px_auto]">
          <Field className="md:col-span-2 xl:col-span-1">
            <FieldLabel htmlFor="sales-product-filter" className="text-sm text-muted-foreground">
              Producto
            </FieldLabel>
            <div className="relative min-w-0">
              <SearchIcon
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                id="sales-product-filter"
                type="search"
                value={productFilter}
                onChange={(event) => {
                  setProductFilter(event.target.value);
                  setPage(1);
                }}
                placeholder="Buscar por nombre de producto…"
                className="h-9 border-line-strong bg-glass pl-9"
              />
            </div>
          </Field>

          <Field data-invalid={rangeError ? true : undefined}>
            <FieldLabel htmlFor="sales-from-filter" className="text-sm text-muted-foreground">
              Desde
            </FieldLabel>
            <DatePickerField
              id="sales-from-filter"
              value={fromDate}
              onChange={(value) => {
                setFromDate(value);
                setPage(1);
              }}
              placeholder="Sin límite"
              invalid={Boolean(rangeError)}
            />
          </Field>

          <Field data-invalid={rangeError ? true : undefined}>
            <FieldLabel htmlFor="sales-to-filter" className="text-sm text-muted-foreground">
              Hasta
            </FieldLabel>
            <DatePickerField
              id="sales-to-filter"
              value={toDate}
              onChange={(value) => {
                setToDate(value);
                setPage(1);
              }}
              placeholder="Sin límite"
              invalid={Boolean(rangeError)}
            />
          </Field>

          <div className="flex items-end md:col-span-2 xl:col-span-1">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-9 w-full gap-1.5 border-line-strong bg-glass px-3 xl:w-auto"
              onClick={clearFilters}
              disabled={!hasFilters}
            >
              <RotateCcwIcon data-icon="inline-start" />
              Limpiar filtros
            </Button>
          </div>
        </div>

        {rangeError ? (
          <Alert
            variant="destructive"
            className="mt-3 border-danger/30 bg-danger/10"
          >
            <TriangleAlertIcon />
            <AlertTitle>Rango de fechas inválido</AlertTitle>
            <AlertDescription>{rangeError}</AlertDescription>
          </Alert>
        ) : null}
      </Card>

      {error && !rangeError ? (
        <Alert variant="destructive" className="border-danger/30 bg-danger/10">
          <TriangleAlertIcon />
          <AlertTitle>No se pudieron cargar las ventas</AlertTitle>
          <AlertDescription>{getApiErrorMessage(error)}</AlertDescription>
        </Alert>
      ) : null}

      {!rangeError ? (
        <Card className="min-w-0 gap-0 overflow-hidden border border-border bg-card py-0 ring-0">
          {initialLoading ? (
            <div className="flex flex-col gap-3 p-4 sm:p-5">
              {[0, 1, 2, 3].map((index) => (
                <div key={index} className="flex items-center gap-4">
                  <Skeleton className="h-5 w-32" />
                  <Skeleton className="h-5 w-56" />
                  <Skeleton className="h-6 w-20" />
                  <Skeleton className="ml-auto h-5 w-24" />
                </div>
              ))}
            </div>
          ) : sales.length === 0 ? (
            <Empty className="border border-dashed border-line-strong py-10">
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  {hasFilters ? <SearchXIcon /> : <ReceiptTextIcon />}
                </EmptyMedia>
                <EmptyTitle>
                  {hasFilters
                    ? "No hay ventas para mostrar"
                    : "Todavía no hay ventas registradas"}
                </EmptyTitle>
                <EmptyDescription>
                  {hasFilters
                    ? "Ninguna venta coincide con los filtros aplicados. Probá ampliar el rango de fechas o buscar otro producto."
                    : "Cuando registres una venta desde Nueva Venta aparecerá acá con su detalle y podrás editarla."}
                </EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                {hasFilters ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="border-line-strong bg-glass"
                    onClick={clearFilters}
                  >
                    Limpiar filtros
                  </Button>
                ) : (
                  <Link
                    href="/sales/new"
                    className={cn(buttonVariants({ size: "lg" }), "gap-2 px-3")}
                  >
                    Registrar primera venta
                  </Link>
                )}
              </EmptyContent>
            </Empty>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table className="min-w-[920px]">
                  <TableHeader className="bg-panel">
                    <TableRow className="border-border hover:bg-transparent">
                      <TableHead className="py-2.5 pl-4 text-muted-foreground sm:pl-5">
                        Fecha
                      </TableHead>
                      <TableHead className="min-w-[240px] py-2.5 text-muted-foreground">
                        Productos
                      </TableHead>
                      <TableHead className="py-2.5 text-muted-foreground">
                        Pago
                      </TableHead>
                      <TableHead className="py-2.5 text-muted-foreground">
                        Vendedor
                      </TableHead>
                      <TableHead className="py-2.5 text-right text-muted-foreground">
                        Total
                      </TableHead>
                      <TableHead className="py-2.5 pr-4 text-right text-muted-foreground sm:pr-5">
                        Acciones
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sales.map((sale) => (
                      <TableRow
                        key={sale.id}
                        className="border-border hover:bg-glass"
                      >
                        <TableCell className="py-3 pl-4 align-top text-sm text-foreground tabular-nums whitespace-nowrap sm:pl-5">
                          {formatDate(sale.date, true)}
                          <span className="mt-0.5 block font-mono text-xs text-muted-foreground">
                            #{sale.id}
                          </span>
                        </TableCell>
                        <TableCell className="min-w-[240px] py-3 align-top">
                          <ul className="flex flex-col gap-1">
                            {sale.products.map((item, index) => (
                              <li
                                key={`${item.item_id}-${index}`}
                                className="text-sm text-pretty text-foreground"
                              >
                                {item.name}{" "}
                                <span className="text-muted-foreground">
                                  ·{" "}
                                  <span className="tabular-nums">
                                    {formatQuantityShort(
                                      item.quantity,
                                      item.sale_unit,
                                    )}
                                  </span>
                                </span>
                              </li>
                            ))}
                          </ul>
                        </TableCell>
                        <TableCell className="py-3 align-top">
                          <div className="flex flex-col items-start gap-1">
                            <PaymentMethodBadge method={sale.payment_method} />
                            {sale.customer_name ? (
                              <span className="text-sm text-muted-foreground">
                                {sale.customer_name}
                              </span>
                            ) : null}
                            {sale.pending > 0 ? (
                              <span className="text-sm font-medium text-warning tabular-nums whitespace-nowrap">
                                Pendiente: {formatCurrency(sale.pending)}
                              </span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="py-3 align-top text-sm text-muted-foreground">
                          {sale.vendedor}
                        </TableCell>
                        <TableCell className="py-3 align-top text-right text-sm font-semibold text-foreground tabular-nums whitespace-nowrap">
                          {formatCurrency(sale.total)}
                        </TableCell>
                        <TableCell className="py-3 pr-4 align-top whitespace-nowrap sm:pr-5">
                          <div className="flex items-center justify-end gap-1 whitespace-nowrap">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="gap-1.5 whitespace-nowrap"
                              onClick={() => setDetailSale(sale)}
                            >
                              <EyeIcon data-icon="inline-start" />
                              Ver detalle
                            </Button>
                            <Link
                              href={`/sales/${sale.id}/edit`}
                              className={cn(
                                buttonVariants({ variant: "ghost", size: "sm" }),
                                "gap-1.5 whitespace-nowrap",
                              )}
                            >
                              <PencilIcon data-icon="inline-start" />
                              Editar
                            </Link>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex min-w-0 flex-col gap-3 border-t border-border px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <p className="text-sm text-muted-foreground">
                  Mostrando{" "}
                  <span className="font-medium text-foreground tabular-nums">
                    {showingFrom}–{showingTo}
                  </span>{" "}
                  de{" "}
                  <span className="font-medium text-foreground tabular-nums">
                    {total}
                  </span>{" "}
                  {total === 1 ? "venta" : "ventas"}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="border-line-strong bg-glass"
                    onClick={() => setPage((value) => Math.max(1, value - 1))}
                    disabled={page <= 1}
                  >
                    <ChevronLeftIcon data-icon="inline-start" />
                    Anterior
                  </Button>
                  <span className="px-1 text-sm text-muted-foreground tabular-nums">
                    Página {page} de {pages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="border-line-strong bg-glass"
                    onClick={() => setPage((value) => Math.min(pages, value + 1))}
                    disabled={page >= pages}
                  >
                    Siguiente
                    <ChevronRightIcon data-icon="inline-end" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </Card>
      ) : null}

      <SaleDetailDialog sale={detailSale} onClose={() => setDetailSale(null)} />
    </div>
  );
}
