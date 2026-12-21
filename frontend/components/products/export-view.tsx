"use client";

import { useDeferredValue, useState } from "react";
import {
  DownloadIcon,
  PrinterIcon,
  RotateCcwIcon,
  SearchIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/page-header";
import { UnitBadge } from "@/components/shared/status-badges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import { productsToCsv } from "@/lib/csv";
import { downloadFile } from "@/lib/download";
import {
  formatDate,
  formatPricePerUnit,
  formatQuantity,
  todayDateInput,
} from "@/lib/format";
import { useProducts } from "@/lib/hooks";
import type { ProductViewMode } from "@/lib/types";

const VIEW_OPTIONS: Array<{ label: string; value: ProductViewMode }> = [
  { label: "Todos los productos", value: "all" },
  { label: "Con stock", value: "in_stock" },
  { label: "Stock bajo", value: "low_stock" },
  { label: "Sin stock", value: "out_of_stock" },
];

const SORT_OPTIONS = [
  { label: "Nombre", value: "name" },
  { label: "Stock", value: "stock" },
  { label: "Precio", value: "price" },
];

const ORDER_OPTIONS = [
  { label: "Ascendente", value: "asc" },
  { label: "Descendente", value: "desc" },
];

export function ExportView() {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [viewMode, setViewMode] = useState<ProductViewMode>("all");
  const [sort, setSort] = useState<"name" | "stock" | "price">("name");
  const [order, setOrder] = useState<"asc" | "desc">("asc");

  const { data, isLoading, error } = useProducts({
    search: deferredSearch.trim() || undefined,
    view_mode: viewMode,
    sort,
    order,
    page: 1,
    limit: 250,
  });

  const products = data?.data ?? [];
  const total = data?.total ?? 0;
  const initialLoading = isLoading && !data;

  const hasFilters =
    search.trim() !== "" ||
    viewMode !== "all" ||
    sort !== "name" ||
    order !== "asc";

  function clearFilters() {
    setSearch("");
    setViewMode("all");
    setSort("name");
    setOrder("asc");
  }

  function handleDownloadCsv() {
    if (products.length === 0) {
      toast.error("No hay productos para exportar con estos filtros.");
      return;
    }
    const csv = productsToCsv(products);
    downloadFile(
      `stockly-inventario-${todayDateInput()}.csv`,
      csv,
      "text/csv;charset=utf-8;",
    );
    toast.success(
      `Catálogo exportado: ${products.length} ${
        products.length === 1 ? "producto" : "productos"
      } en CSV`,
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-5">
      <div className="print-hide">
        <PageHeader
          title="Exportar productos"
          description="Revisá el catálogo con los filtros aplicados e imprimí o descargá el CSV con las cantidades exactas y la unidad de cada producto."
          backHref="/products"
          backLabel="Volver al inventario"
          actions={
            <>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className="h-9 gap-2 border-line-strong bg-glass px-3"
                onClick={() => window.print()}
              >
                <PrinterIcon data-icon="inline-start" />
                Imprimir
              </Button>
              <Button
                type="button"
                size="lg"
                className="h-9 gap-2 px-3"
                onClick={handleDownloadCsv}
                disabled={initialLoading}
              >
                <DownloadIcon data-icon="inline-start" />
                Descargar CSV
              </Button>
            </>
          }
        />
      </div>

      <Card className="print-hide min-w-0 border border-border bg-card p-3 ring-0 sm:p-4">
        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative min-w-0 flex-1">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por nombre o código de barras…"
              aria-label="Buscar productos"
              className="h-9 border-line-strong bg-glass pl-9"
            />
          </div>
          <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-3 lg:shrink-0">
            <Select
              items={VIEW_OPTIONS}
              value={viewMode}
              onValueChange={(value) => {
                if (value) setViewMode(value as ProductViewMode);
              }}
            >
              <SelectTrigger
                aria-label="Filtrar por estado de stock"
                className="h-9 w-full border-line-strong bg-glass lg:w-[180px]"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {VIEW_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>

            <Select
              items={SORT_OPTIONS}
              value={sort}
              onValueChange={(value) => {
                if (value) setSort(value as "name" | "stock" | "price");
              }}
            >
              <SelectTrigger
                aria-label="Ordenar por"
                className="h-9 w-full border-line-strong bg-glass lg:w-[150px]"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {SORT_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>

            <Select
              items={ORDER_OPTIONS}
              value={order}
              onValueChange={(value) => {
                if (value) setOrder(value as "asc" | "desc");
              }}
            >
              <SelectTrigger
                aria-label="Orden"
                className="h-9 w-full border-line-strong bg-glass lg:w-[150px]"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {ORDER_OPTIONS.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        </div>
      </Card>

      <div className="print-hide flex min-w-0 flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" role="status" aria-live="polite">
          <span className="font-medium text-foreground tabular-nums">
            {total}
          </span>{" "}
          {total === 1 ? "producto coincide" : "productos coinciden"} con los
          filtros aplicados.
        </p>
        {hasFilters ? (
          <Button
            type="button"
            variant="ghost"
            size="lg"
            className="h-9 gap-2 px-3 text-muted-foreground hover:text-foreground"
            onClick={clearFilters}
          >
            <RotateCcwIcon data-icon="inline-start" />
            Limpiar filtros
          </Button>
        ) : null}
      </div>

      {error ? (
        <Alert variant="destructive" className="border-danger/30 bg-danger/10">
          <TriangleAlertIcon />
          <AlertTitle>No se pudo cargar el catálogo</AlertTitle>
          <AlertDescription>{getApiErrorMessage(error)}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="print-sheet min-w-0 gap-0 overflow-hidden border border-border bg-card py-0 ring-0">
        <div className="print-only border-b border-border px-4 py-3">
          <p className="text-base font-semibold text-foreground">
            Catálogo de productos · Stockly
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {formatDate(todayDateInput())} · {total}{" "}
            {total === 1 ? "producto" : "productos"}
          </p>
        </div>

        {initialLoading ? (
          <div className="flex flex-col gap-3 p-4 sm:p-5">
            {[0, 1, 2, 3, 4].map((index) => (
              <div key={index} className="flex items-center gap-4">
                <Skeleton className="h-5 w-48" />
                <Skeleton className="h-5 w-16" />
                <Skeleton className="h-5 w-24" />
                <Skeleton className="ml-auto h-7 w-24" />
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-muted-foreground sm:px-5">
            Sin resultados para estos filtros.
          </p>
        ) : (
          <div className="print-table-wrap overflow-x-auto">
            <Table className="min-w-[920px]">
              <TableHeader className="bg-panel">
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="py-2.5 pl-4 text-muted-foreground sm:pl-5">
                    Producto
                  </TableHead>
                  <TableHead className="py-2.5 text-muted-foreground">
                    Código
                  </TableHead>
                  <TableHead className="py-2.5 text-muted-foreground">
                    Unidad
                  </TableHead>
                  <TableHead className="py-2.5 text-right text-muted-foreground">
                    Stock
                  </TableHead>
                  <TableHead className="py-2.5 text-right text-muted-foreground">
                    Stock mínimo
                  </TableHead>
                  <TableHead className="py-2.5 text-right text-muted-foreground">
                    Precio
                  </TableHead>
                  <TableHead className="py-2.5 pr-4 text-muted-foreground sm:pr-5">
                    Vencimiento
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((product) => (
                  <TableRow key={product.id} className="border-border hover:bg-glass">
                    <TableCell className="max-w-[260px] py-3 pl-4 align-top sm:pl-5">
                      <span className="block text-sm font-medium text-pretty text-foreground">
                        {product.name}
                      </span>
                      {product.description ? (
                        <span className="mt-0.5 block text-xs text-pretty text-muted-foreground">
                          {product.description}
                        </span>
                      ) : null}
                    </TableCell>
                    <TableCell className="py-3 align-top font-mono text-xs text-muted-foreground">
                      {product.barcode}
                    </TableCell>
                    <TableCell className="py-3 align-top">
                      <UnitBadge unit={product.sale_unit} />
                    </TableCell>
                    <TableCell className="py-3 text-right align-top text-sm font-medium text-foreground tabular-nums whitespace-nowrap">
                      {formatQuantity(product.stock, product.sale_unit)}
                    </TableCell>
                    <TableCell className="py-3 text-right align-top text-sm text-muted-foreground tabular-nums whitespace-nowrap">
                      {formatQuantity(product.min_stock, product.sale_unit)}
                    </TableCell>
                    <TableCell className="py-3 text-right align-top text-sm font-medium text-foreground tabular-nums whitespace-nowrap">
                      {formatPricePerUnit(product.price, product.sale_unit)}
                    </TableCell>
                    <TableCell className="py-3 pr-4 align-top text-sm whitespace-nowrap text-muted-foreground tabular-nums sm:pr-5">
                      {product.expiration_date
                        ? formatDate(product.expiration_date)
                        : "Sin vencimiento"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>
    </div>
  );
}
