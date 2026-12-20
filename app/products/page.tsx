"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { Barcode, PackagePlus, PackageSearch, Plus, Search, X } from "lucide-react"
import { toast } from "sonner"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { ConfirmDialog, EmptyState, PageHeader, StockPill, UnitBadge } from "@/components/shared"
import { isLowStock, isOutOfStock } from "@/lib/domain"
import { formatCurrency, formatQuantity, formatNumber, pluralize } from "@/lib/format"
import { useStockly } from "@/lib/store"
import type { Product } from "@/lib/types"

type StockFilter = "all" | "low" | "out"

export default function ProductsPage() {
  const { products, deleteProduct } = useStockly()
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("all")
  const [stockFilter, setStockFilter] = useState<StockFilter>("all")
  const [productToDelete, setProductToDelete] = useState<Product | null>(null)

  const categories = useMemo(() => {
    const set = new Set(products.map((product) => product.category))
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"))
  }, [products])

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return products
      .filter((product) => {
        if (category !== "all" && product.category !== category) return false
        if (stockFilter === "low" && !isLowStock(product)) return false
        if (stockFilter === "out" && !isOutOfStock(product)) return false
        if (!term) return true
        return (
          product.name.toLowerCase().includes(term) ||
          product.barcode.toLowerCase().includes(term) ||
          product.category.toLowerCase().includes(term)
        )
      })
      .sort((a, b) => a.name.localeCompare(b.name, "es"))
  }, [products, search, category, stockFilter])

  const lowCount = products.filter(isLowStock).length
  const outCount = products.filter(isOutOfStock).length
  const hasFilters = search.trim() !== "" || category !== "all" || stockFilter !== "all"

  function clearFilters() {
    setSearch("")
    setCategory("all")
    setStockFilter("all")
  }

  function confirmDelete() {
    if (!productToDelete) return
    const name = productToDelete.name
    deleteProduct(productToDelete.id)
    setProductToDelete(null)
    toast.success(`Producto "${name}" eliminado del inventario`)
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Inventario"
        description="Administra los productos, precios y niveles de stock de tu negocio."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/products/barcodes">
                <Barcode data-icon="inline-start" aria-hidden />
                Códigos de barras
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/inventory">Control de stock</Link>
            </Button>
            <Button asChild>
              <Link href="/products/new">
                <Plus data-icon="inline-start" aria-hidden />
                Nuevo producto
              </Link>
            </Button>
          </>
        }
      />

      <Card className="gap-4 py-4 shadow-none">
        <CardContent className="flex flex-col gap-4 px-4">
          {/* Barra de filtros */}
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden
              />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Buscar por nombre, código de barras o categoría…"
                className="pl-9"
                aria-label="Buscar productos"
                autoComplete="off"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3.5" aria-hidden />
                </button>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger className="w-full min-w-0 sm:w-[190px]" aria-label="Filtrar por categoría">
                  <SelectValue placeholder="Categoría" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="all">Todas las categorías</SelectItem>
                    {categories.map((item) => (
                      <SelectItem key={item} value={item}>
                        {item}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>

              <Select value={stockFilter} onValueChange={(value) => setStockFilter(value as StockFilter)}>
                <SelectTrigger className="w-full min-w-0 sm:w-[180px]" aria-label="Filtrar por estado de stock">
                  <SelectValue placeholder="Estado de stock" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="all">Todo el stock</SelectItem>
                    <SelectItem value="low">Stock bajo ({lowCount})</SelectItem>
                    <SelectItem value="out">Agotados ({outCount})</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>

              {hasFilters ? (
                <Button type="button" variant="ghost" onClick={clearFilters}>
                  <X data-icon="inline-start" aria-hidden />
                  Limpiar
                </Button>
              ) : null}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>
              <span className="font-semibold text-foreground tabular-nums">{formatNumber(filtered.length)}</span>{" "}
              {filtered.length === 1 ? "producto" : "productos"}
              {hasFilters ? " con los filtros aplicados" : " en el catálogo"}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-warning" aria-hidden />
              {pluralize(lowCount, "producto con stock bajo", "productos con stock bajo")}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-1.5 rounded-full bg-danger" aria-hidden />
              {pluralize(outCount, "producto agotado", "productos agotados")}
            </span>
          </div>

          {products.length === 0 ? (
            <EmptyState
              icon={PackagePlus}
              title="Tu inventario está vacío"
              description="Agrega tu primer producto para empezar a vender desde el punto de venta."
              action={
                <Button asChild>
                  <Link href="/products/new">
                    <Plus data-icon="inline-start" aria-hidden />
                    Nuevo producto
                  </Link>
                </Button>
              }
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={PackageSearch}
              title="Sin resultados"
              description="Ningún producto coincide con la búsqueda o los filtros seleccionados."
              action={
                <Button variant="outline" onClick={clearFilters}>
                  Limpiar filtros
                </Button>
              }
            />
          ) : (
            <div className="scrollbar-thin overflow-x-auto rounded-lg border border-border">
              <Table className="min-w-[860px]">
                <TableHeader>
                  <TableRow className="bg-panel/60 hover:bg-panel/60">
                    <TableHead className="min-w-[200px] pl-4 text-xs text-muted-foreground">Producto</TableHead>
                    <TableHead className="text-xs text-muted-foreground">Categoría</TableHead>
                    <TableHead className="text-xs text-muted-foreground">Unidad</TableHead>
                    <TableHead className="text-right text-xs text-muted-foreground">Precio</TableHead>
                    <TableHead className="text-right text-xs text-muted-foreground">Stock</TableHead>
                    <TableHead className="text-right text-xs text-muted-foreground">Mínimo</TableHead>
                    <TableHead className="pr-4 text-right text-xs text-muted-foreground">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((product) => (
                    <TableRow key={product.id}>
                      <TableCell className="min-w-[200px] py-2.5 pl-4">
                        <div className="flex flex-col gap-0.5">
                          <Link
                            href={`/products/${product.id}`}
                            className="text-sm font-medium text-foreground hover:text-primary hover:underline underline-offset-4"
                          >
                            {product.name}
                          </Link>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {product.barcode}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                        {product.category}
                      </TableCell>
                      <TableCell>
                        <UnitBadge unit={product.unit} />
                      </TableCell>
                      <TableCell className="text-right text-sm font-medium whitespace-nowrap text-foreground tabular-nums">
                        {formatCurrency(product.price)}
                        {product.unit === "kg" ? (
                          <span className="ml-1 text-[11px] font-normal text-muted-foreground">/kg</span>
                        ) : null}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end">
                          <StockPill quantity={product.stock} minStock={product.minStock} unit={product.unit} />
                        </div>
                      </TableCell>
                      <TableCell className="text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                        {formatQuantity(product.minStock, product.unit)}
                      </TableCell>
                      <TableCell className="py-2.5 pr-4">
                        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                          <Button variant="outline" size="xs" asChild>
                            <Link href={`/products/${product.id}`}>Ver</Link>
                          </Button>
                          <Button variant="outline" size="xs" asChild>
                            <Link href={`/products/${product.id}#editar-producto`}>Editar</Link>
                          </Button>
                          <Button
                            variant="ghost"
                            size="xs"
                            className="text-danger hover:bg-danger-soft hover:text-danger"
                            onClick={() => setProductToDelete(product)}
                            aria-label={`Eliminar ${product.name}`}
                          >
                            Eliminar
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {filtered.length > 0 && filtered.length !== products.length ? (
            <p className="text-xs text-muted-foreground">
              Mostrando {filtered.length} de {products.length} productos.{" "}
              <Badge variant="secondary" className="align-middle">
                Filtros activos
              </Badge>
            </p>
          ) : null}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={productToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setProductToDelete(null)
        }}
        title={productToDelete ? `¿Eliminar "${productToDelete.name}"?` : "¿Eliminar producto?"}
        description="Se quitará del inventario y del punto de venta. Las ventas registradas conservarán el nombre y el importe del producto."
        confirmLabel="Eliminar producto"
        destructive
        onConfirm={confirmDelete}
      />
    </div>
  )
}
