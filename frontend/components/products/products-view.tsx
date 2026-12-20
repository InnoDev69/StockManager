"use client";

import { useDeferredValue, useState } from "react";
import Link from "next/link";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  EyeIcon,
  PencilIcon,
  SearchIcon,
  SearchXIcon,
  TriangleAlertIcon,
} from "lucide-react";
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
import { StockStatusBadge, UnitBadge } from "@/components/shared/status-badges";
import {
  formatDate,
  formatPricePerUnit,
  formatQuantityShort,
  formatStockDisponible,
} from "@/lib/format";
import { getApiErrorMessage } from "@/lib/api";
import { useProducts } from "@/lib/hooks";
import type { ProductViewMode } from "@/lib/types";
import { cn } from "@/lib/utils";

const VIEW_OPTIONS: Array<{ label: string; value: ProductViewMode }> = [
  { label: "Todos los productos", value: "all" },
  { label: "Con stock", value: "in_stock" },
  { label: "Stock bajo", value: "low_stock" },
  { label: "Sin stock", value: "out_of_stock" },
];

const SORT_OPTIONS = [
  { label: "Nombre (A–Z)", value: "name-asc" },
  { label: "Nombre (Z–A)", value: "name-desc" },
  { label: "Stock: menor primero", value: "stock-asc" },
  { label: "Stock: mayor primero", value: "stock-desc" },
  { label: "Precio: menor primero", value: "price-asc" },
  { label: "Precio: mayor primero", value: "price-desc" },
];

const PAGE_SIZE = 10;

export function ProductsView() {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [viewMode, setViewMode] = useState<ProductViewMode>("all");
  const [sortValue, setSortValue] = useState("name-asc");
  const [page, setPage] = useState(1);

  const [sort, order] = sortValue.split("-") as [
    "name" | "stock" | "price",
    "asc" | "desc",
  ];

  const { data, isLoading, error } = useProducts({
    search: deferredSearch.trim() || undefined,
    view_mode: viewMode,
    sort,
    order,
    page,
    limit: PAGE_SIZE,
  });

  const products = data?.data ?? [];
  const total = data?.total ?? 0;
  const pages = data?.pages ?? 1;
  const showingFrom = total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const showingTo = Math.min(total, page * PAGE_SIZE);

  const hasFilters =
    search.trim() !== "" || viewMode !== "all" || sortValue !== "name-asc";

  function clearFilters() {
    setSearch("");
    setViewMode("all");
    setSortValue("name-asc");
    setPage(1);
  }

  const initialLoading = isLoading && !data;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Card className="min-w-0 border border-border bg-card p-3 ring-0 sm:p-4">
        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Buscar por nombre, código o descripción…"
              aria-label="Buscar productos"
              className="h-9 border-line-strong bg-glass pl-9"
            />
          </div>
          <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 lg:w-auto lg:shrink-0">
            <Select
              items={VIEW_OPTIONS}
              value={viewMode}
              onValueChange={(value) => {
                if (value) {
                  setViewMode(value as ProductViewMode);
                  setPage(1);
                }
              }}
            >
              <SelectTrigger
                aria-label="Filtrar por estado de stock"
                className="h-9 w-full min-w-0 border-line-strong bg-glass lg:w-[190px]"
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
              value={sortValue}
              onValueChange={(value) => {
                if (value) {
                  setSortValue(value);
                  setPage(1);
                }
              }}
            >
              <SelectTrigger
                aria-label="Ordenar productos"
                className="h-9 w-full min-w-0 border-line-strong bg-glass lg:w-[190px]"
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
          </div>
        </div>
      </Card>

      {error ? (
        <Alert variant="destructive" className="border-danger/30 bg-danger/10">
          <TriangleAlertIcon />
          <AlertTitle>No se pudo cargar el inventario</AlertTitle>
          <AlertDescription>{getApiErrorMessage(error)}</AlertDescription>
        </Alert>
      ) : null}

      <Card className="min-w-0 gap-0 overflow-hidden border border-border bg-card py-0 ring-0">
        {initialLoading ? (
          <div className="flex flex-col gap-3 p-4 sm:p-5">
            {[0, 1, 2, 3, 4].map((index) => (
              <div key={index} className="flex items-center gap-4">
                <Skeleton className="h-5 w-48" />
                <Skeleton className="h-5 w-16" />
                <Skeleton className="h-5 w-28" />
                <Skeleton className="ml-auto h-7 w-24" />
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <Empty className="border border-dashed border-line-strong py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <SearchXIcon />
              </EmptyMedia>
              <EmptyTitle>No se encontraron productos</EmptyTitle>
              <EmptyDescription>
                {hasFilters
                  ? "No hay productos que coincidan con la búsqueda o los filtros aplicados. Probá con otros criterios."
                  : "Todavía no hay productos en el inventario. Creá el primero para empezar a vender."}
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
                  href="/products/new"
                  className={buttonVariants({ size: "lg" })}
                >
                  Crear producto
                </Link>
              )}
            </EmptyContent>
          </Empty>
        ) : (
          <>
            <div className="overflow-x-auto">
              <Table className="min-w-[900px]">
                <TableHeader className="bg-panel">
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="min-w-[220px] py-2.5 pl-4 text-muted-foreground sm:pl-5">
                      Producto
                    </TableHead>
                    <TableHead className="py-2.5 text-muted-foreground">
                      Unidad
                    </TableHead>
                    <TableHead className="py-2.5 text-muted-foreground">
                      Stock
                    </TableHead>
                    <TableHead className="py-2.5 text-muted-foreground">
                      Stock mínimo
                    </TableHead>
                    <TableHead className="py-2.5 text-muted-foreground">
                      Precio
                    </TableHead>
                    <TableHead className="py-2.5 text-muted-foreground">
                      Vencimiento
                    </TableHead>
                    <TableHead className="py-2.5 pr-4 text-right text-muted-foreground sm:pr-5">
                      Acciones
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.map((product) => (
                    <TableRow
                      key={product.id}
                      className="border-border hover:bg-glass"
                    >
                      <TableCell className="min-w-[220px] py-3 pl-4 align-middle sm:pl-5">
                        <div className="min-w-0">
                          <Link
                            href={`/products/${product.id}`}
                            className="block rounded-sm text-sm font-medium text-pretty text-foreground outline-none hover:text-brand focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            {product.name}
                          </Link>
                          <span className="mt-0.5 block font-mono text-xs text-muted-foreground">
                            {product.barcode}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="py-3 align-middle">
                        <UnitBadge unit={product.sale_unit} />
                      </TableCell>
                      <TableCell className="py-3 align-middle">
                        <div className="flex flex-col items-start gap-1">
                          <span className="text-sm font-medium text-foreground tabular-nums whitespace-nowrap">
                            {formatStockDisponible(
                              product.stock,
                              product.sale_unit,
                            )}
                          </span>
                          <StockStatusBadge product={product} />
                        </div>
                      </TableCell>
                      <TableCell className="py-3 align-middle text-sm text-muted-foreground tabular-nums whitespace-nowrap">
                        {formatQuantityShort(
                          product.min_stock,
                          product.sale_unit,
                        )}
                      </TableCell>
                      <TableCell className="py-3 align-middle text-sm font-medium text-foreground tabular-nums whitespace-nowrap">
                        {formatPricePerUnit(
                          product.price,
                          product.sale_unit,
                        )}
                      </TableCell>
                      <TableCell className="py-3 align-middle text-sm text-muted-foreground whitespace-nowrap">
                        {product.expiration_date
                          ? formatDate(product.expiration_date)
                          : "Sin vencimiento"}
                      </TableCell>
                      <TableCell className="py-3 pr-4 align-middle whitespace-nowrap sm:pr-5">
                        <div className="flex items-center justify-end gap-1 whitespace-nowrap">
                          <Link
                            href={`/products/${product.id}`}
                            className={cn(
                              buttonVariants({ variant: "ghost", size: "sm" }),
                              "gap-1.5 whitespace-nowrap",
                            )}
                          >
                            <EyeIcon data-icon="inline-start" />
                            Ver
                          </Link>
                          <Link
                            href={`/products/${product.id}/edit`}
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
                {total === 1 ? "producto" : "productos"}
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
    </div>
  );
}
