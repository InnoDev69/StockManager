"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import {
  ArrowLeftRight,
  Boxes,
  History,
  PackageCheck,
  PackageX,
  ScanBarcode,
  Search,
  SlidersHorizontal,
  TriangleAlert,
  X,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field"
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
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { EmptyState, KpiCard, PageHeader, StockPill } from "@/components/shared"
import { isLowStock, isOutOfStock } from "@/lib/domain"
import {
  formatCurrency,
  formatDateTime,
  formatQuantity,
  parseQuantityValue,
  pluralize,
  roundMoney,
  roundQuantity,
} from "@/lib/format"
import { useStockly } from "@/lib/store"
import type { MovementType, Product } from "@/lib/types"

type StockFilter = "all" | "low" | "out"
type AdjustType = "entrada" | "salida" | "fijar"

const MOVEMENT_META: Record<MovementType, { label: string; className: string }> = {
  entrada: { label: "Entrada", className: "border-primary/30 bg-brand-soft text-primary" },
  salida: { label: "Salida", className: "border-danger/30 bg-danger-soft text-danger" },
  ajuste: { label: "Ajuste", className: "border-info/30 bg-info-soft text-info" },
  venta: { label: "Venta", className: "border-border bg-panel-2/70 text-muted-foreground" },
  edicion: { label: "Edición", className: "border-warning/30 bg-warning-soft text-warning" },
}

export default function InventoryPage() {
  const { products, movements, adjustStock } = useStockly()

  const [search, setSearch] = useState("")
  const [filter, setFilter] = useState<StockFilter>("all")

  const [adjusting, setAdjusting] = useState<Product | null>(null)
  const [adjustType, setAdjustType] = useState<AdjustType>("entrada")
  const [adjustValue, setAdjustValue] = useState("")
  const [adjustReason, setAdjustReason] = useState("")
  const [adjustError, setAdjustError] = useState<string | null>(null)
  const [adjustAttempted, setAdjustAttempted] = useState(false)

  const productById = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products]
  )

  const lowCount = products.filter(isLowStock).length
  const outCount = products.filter(isOutOfStock).length
  const inventoryValue = useMemo(
    () =>
      roundMoney(
        products.reduce((sum, product) => sum + product.stock * (product.cost ?? product.price), 0)
      ),
    [products]
  )

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return products
      .filter((product) => {
        if (filter === "low" && !isLowStock(product)) return false
        if (filter === "out" && !isOutOfStock(product)) return false
        if (!term) return true
        return (
          product.name.toLowerCase().includes(term) ||
          product.barcode.toLowerCase().includes(term)
        )
      })
      .sort((a, b) => {
        const aRisk = a.stock <= 0 ? 0 : a.stock <= a.minStock ? 1 : 2
        const bRisk = b.stock <= 0 ? 0 : b.stock <= b.minStock ? 1 : 2
        if (aRisk !== bRisk) return aRisk - bRisk
        return a.name.localeCompare(b.name, "es")
      })
  }, [products, search, filter])

  const recentMovements = useMemo(
    () =>
      [...movements]
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
        .slice(0, 9),
    [movements]
  )

  /* ── Ajuste de stock ──────────────────────────────────────── */

  function openAdjust(product: Product) {
    setAdjusting(product)
    setAdjustType("entrada")
    setAdjustValue("")
    setAdjustReason("")
    setAdjustError(null)
    setAdjustAttempted(false)
  }

  const parsedAdjust = adjusting
    ? parseQuantityValue(adjustValue, adjusting.unit, { allowZero: adjustType === "fijar" })
    : null

  const adjustFieldError = (() => {
    if (!adjusting || !parsedAdjust) return null
    if (!adjustAttempted) return null
    if (!parsedAdjust.ok) return parsedAdjust.error
    if (adjustType === "salida" && parsedAdjust.value > adjusting.stock) {
      return `No puedes retirar más stock del disponible (${formatQuantity(adjusting.stock, adjusting.unit)})`
    }
    return null
  })()

  const previewStock = (() => {
    if (!adjusting || !parsedAdjust || !parsedAdjust.ok) return null
    if (adjustType === "entrada") return roundQuantity(adjusting.stock + parsedAdjust.value)
    if (adjustType === "salida") return roundQuantity(adjusting.stock - parsedAdjust.value)
    return parsedAdjust.value
  })()

  function submitAdjust() {
    if (!adjusting || !parsedAdjust) return
    setAdjustAttempted(true)
    setAdjustError(null)
    if (!parsedAdjust.ok) return
    if (!adjusting) return
    if (adjustType === "salida" && parsedAdjust.value > adjusting.stock) return

    const result = adjustStock({
      productId: adjusting.id,
      type: adjustType,
      value: parsedAdjust.value,
      reason: adjustReason,
    })
    if (!result.ok) {
      setAdjustError(result.error)
      return
    }
    const nextStock = previewStock ?? adjusting.stock
    toast.success(
      `Stock de "${adjusting.name}" actualizado: ${formatQuantity(nextStock, adjusting.unit)}`
    )
    setAdjusting(null)
  }

  const adjustValueLabel =
    adjustType === "entrada"
      ? "Cantidad a ingresar"
      : adjustType === "salida"
        ? "Cantidad a retirar"
        : "Nuevo stock"

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Control de stock"
        description="Registra entradas, salidas y ajustes por conteo físico. Cada movimiento queda en el historial."
        actions={
          <>
            <Button asChild>
              <Link href="/inventory/stock_scan">
                <ScanBarcode data-icon="inline-start" aria-hidden />
                Escaneo de stock
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/products">
                <Boxes data-icon="inline-start" aria-hidden />
                Ir al inventario
              </Link>
            </Button>
          </>
        }
      />

      <section aria-label="Resumen de stock" className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        <KpiCard
          label="Stock bajo"
          value={String(lowCount)}
          hint={outCount > 0 ? `${pluralize(outCount, "agotado", "agotados")} incluidos` : "Sobre el mínimo no hay alertas"}
          icon={TriangleAlert}
          tone="warning"
        />
        <KpiCard
          label="Productos agotados"
          value={String(outCount)}
          hint="Sin existencias para vender"
          icon={PackageX}
          tone="neutral"
        />
        <KpiCard
          label="Valor del inventario"
          value={formatCurrency(inventoryValue)}
          hint="Stock actual valorado al costo (o al precio si no hay costo)"
          icon={PackageCheck}
          tone="primary"
        />
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]">
        <Card className="min-w-0 gap-4 py-4 shadow-none">
          <CardHeader className="gap-1 px-4">
            <CardTitle className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              Existencias
            </CardTitle>
            <CardDescription className="text-xs">
              Los productos agotados y con stock bajo aparecen primero.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex min-w-0 flex-col gap-3 px-4">
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <div className="relative min-w-0 flex-1">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden
                />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Buscar por nombre o código de barras…"
                  className="pl-9"
                  aria-label="Buscar productos en stock"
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
              <Select value={filter} onValueChange={(value) => setFilter(value as StockFilter)}>
                <SelectTrigger className="w-full sm:w-[180px]" aria-label="Filtrar existencias">
                  <SelectValue placeholder="Estado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="all">Todo el stock</SelectItem>
                    <SelectItem value="low">Stock bajo ({lowCount})</SelectItem>
                    <SelectItem value="out">Agotados ({outCount})</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            {filtered.length === 0 ? (
              <EmptyState
                icon={Search}
                title="Sin resultados"
                description="Ningún producto coincide con la búsqueda o el filtro seleccionado."
                action={
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSearch("")
                      setFilter("all")
                    }}
                  >
                    Limpiar filtros
                  </Button>
                }
              />
            ) : (
              <div className="scrollbar-thin overflow-x-auto rounded-lg border border-border">
                <Table className="min-w-[620px]">
                  <TableHeader>
                    <TableRow className="bg-panel/60 hover:bg-panel/60">
                      <TableHead className="min-w-[220px] pl-4 text-xs text-muted-foreground">Producto</TableHead>
                      <TableHead className="text-right text-xs text-muted-foreground">Stock actual</TableHead>
                      <TableHead className="text-right text-xs text-muted-foreground">Mínimo</TableHead>
                      <TableHead className="pr-4 text-right text-xs text-muted-foreground">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filtered.map((product) => (
                      <TableRow key={product.id}>
                        <TableCell className="py-2.5 pl-4">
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
                        <TableCell className="text-right">
                          <div className="flex justify-end">
                            <StockPill quantity={product.stock} minStock={product.minStock} unit={product.unit} />
                          </div>
                        </TableCell>
                        <TableCell className="text-right text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                          {formatQuantity(product.minStock, product.unit)}
                        </TableCell>
                        <TableCell className="py-2.5 pr-4">
                          <div className="flex justify-end whitespace-nowrap">
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => openAdjust(product)}
                            >
                              <ArrowLeftRight data-icon="inline-start" aria-hidden />
                              Ajustar
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Movimientos recientes */}
        <Card className="min-w-0 gap-4 py-4 shadow-none">
          <CardHeader className="gap-1 px-4">
            <CardTitle className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              <History className="size-3.5" aria-hidden />
              Movimientos recientes
            </CardTitle>
            <CardDescription className="text-xs">
              Ventas, ediciones, entradas, salidas y ajustes de los últimos días.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-4">
            {recentMovements.length === 0 ? (
              <EmptyState
                icon={History}
                title="Sin movimientos"
                description="Los ajustes de stock y las ventas aparecerán aquí."
                className="py-8 md:py-10"
              />
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {recentMovements.map((movement) => {
                  const product = productById.get(movement.productId)
                  const meta = MOVEMENT_META[movement.type]
                  const unit = product?.unit ?? "unit"
                  return (
                    <li key={movement.id} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-foreground">
                          {product?.name ?? "Producto eliminado"}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                          {movement.reason}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                          {formatDateTime(movement.date)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <Badge variant="outline" className={cn("font-medium", meta.className)}>
                          {meta.label}
                        </Badge>
                        <span
                          className={cn(
                            "text-xs font-semibold whitespace-nowrap tabular-nums",
                            movement.quantity > 0
                              ? "text-primary"
                              : movement.quantity < 0
                                ? "text-danger"
                                : "text-muted-foreground"
                          )}
                        >
                          {movement.quantity > 0 ? "+" : movement.quantity < 0 ? "−" : ""}{" "}
                          {formatQuantity(Math.abs(movement.quantity), unit)}
                        </span>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Dialog: ajustar stock */}
      <Dialog
        open={adjusting !== null}
        onOpenChange={(open) => {
          if (!open) setAdjusting(null)
        }}
      >
        <DialogContent className="w-[calc(100%-1.5rem)] sm:max-w-md">
          {adjusting ? (
            <>
              <DialogHeader>
                <DialogTitle>Ajustar stock</DialogTitle>
                <DialogDescription>
                  {adjusting.name} · Stock actual{" "}
                  <span className="font-medium text-foreground tabular-nums">
                    {formatQuantity(adjusting.stock, adjusting.unit)}
                  </span>
                </DialogDescription>
              </DialogHeader>

              <div className="flex flex-col gap-4">
                {adjustError ? (
                  <Alert variant="destructive" className="border-destructive/40 bg-danger-soft">
                    <TriangleAlert aria-hidden />
                    <AlertTitle>No se pudo ajustar el stock</AlertTitle>
                    <AlertDescription>{adjustError}</AlertDescription>
                  </Alert>
                ) : null}

                <Field>
                  <FieldLabel id="ajuste-tipo-label">Tipo de movimiento</FieldLabel>
                  <ToggleGroup
                    type="single"
                    value={adjustType}
                    onValueChange={(value) => {
                      if (value === "entrada" || value === "salida" || value === "fijar") {
                        setAdjustType(value)
                        setAdjustAttempted(false)
                        setAdjustError(null)
                      }
                    }}
                    variant="outline"
                    aria-labelledby="ajuste-tipo-label"
                    className="grid w-full grid-cols-3"
                  >
                    <ToggleGroupItem
                      value="entrada"
                      className="data-[state=on]:border-primary/40 data-[state=on]:bg-brand-soft data-[state=on]:text-primary"
                    >
                      Entrada
                    </ToggleGroupItem>
                    <ToggleGroupItem
                      value="salida"
                      className="data-[state=on]:border-primary/40 data-[state=on]:bg-brand-soft data-[state=on]:text-primary"
                    >
                      Salida
                    </ToggleGroupItem>
                    <ToggleGroupItem
                      value="fijar"
                      className="data-[state=on]:border-primary/40 data-[state=on]:bg-brand-soft data-[state=on]:text-primary"
                    >
                      Fijar stock
                    </ToggleGroupItem>
                  </ToggleGroup>
                </Field>

                <Field data-invalid={Boolean(adjustFieldError)}>
                  <FieldLabel htmlFor="ajuste-cantidad">
                    {adjustValueLabel} <span className="text-danger">*</span>
                  </FieldLabel>
                  <div className="relative">
                    <Input
                      id="ajuste-cantidad"
                      value={adjustValue}
                      onChange={(event) => {
                        setAdjustValue(event.target.value)
                        setAdjustError(null)
                      }}
                      inputMode="decimal"
                      placeholder={adjustType === "fijar" ? "10" : adjusting.unit === "kg" ? "1,500" : "3"}
                      className="pr-10 tabular-nums"
                      autoComplete="off"
                      aria-invalid={Boolean(adjustFieldError)}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                      {adjusting.unit === "kg" ? "kg" : "u"}
                    </span>
                  </div>
                  {adjustFieldError ? (
                    <FieldError>{adjustFieldError}</FieldError>
                  ) : (
                    <FieldDescription className="text-xs">
                      {adjusting.unit === "kg"
                        ? "Acepta punto o coma y hasta 3 decimales (ej. 1,500 = 1,500 kg)."
                        : "Solo números enteros para productos por unidad."}
                    </FieldDescription>
                  )}
                </Field>

                <Field>
                  <FieldLabel htmlFor="ajuste-motivo">Motivo (opcional)</FieldLabel>
                  <Input
                    id="ajuste-motivo"
                    value={adjustReason}
                    onChange={(event) => setAdjustReason(event.target.value)}
                    placeholder={
                      adjustType === "entrada"
                        ? "Reposición de proveedor"
                        : adjustType === "salida"
                          ? "Producto dañado"
                          : "Ajuste por conteo físico"
                    }
                    maxLength={120}
                    autoComplete="off"
                  />
                </Field>

                <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-panel/50 p-3 text-sm">
                  <span className="text-muted-foreground">Stock resultante</span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {previewStock !== null ? formatQuantity(Math.max(0, previewStock), adjusting.unit) : "—"}
                  </span>
                </div>
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setAdjusting(null)}>
                  Cancelar
                </Button>
                <Button type="button" onClick={submitAdjust}>
                  <SlidersHorizontal data-icon="inline-start" aria-hidden />
                  Aplicar ajuste
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
