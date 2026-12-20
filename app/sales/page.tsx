"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { CalendarX, Eye, Pencil, Plus, ReceiptText, SearchX, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { EmptyState, PageHeader, PaymentBadge } from "@/components/shared"
import { lineTotal, saleCredit, saleNumberLabel } from "@/lib/domain"
import {
  formatCurrency,
  formatDateTime,
  formatQuantity,
  isWithinRange,
  pluralize,
  roundMoney,
} from "@/lib/format"
import { useStockly } from "@/lib/store"
import type { Sale } from "@/lib/types"

export default function SalesPage() {
  const { sales, products, customers } = useStockly()

  const [productFilter, setProductFilter] = useState("all")
  const [fromDate, setFromDate] = useState("")
  const [toDate, setToDate] = useState("")
  const [detailId, setDetailId] = useState<string | null>(null)

  // Abre el comprobante cuando se llega desde otro módulo con ?venta=<id>.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const venta = params.get("venta")
    if (venta) {
      setDetailId(venta)
      window.history.replaceState(null, "", "/sales")
    }
  }, [])

  const productOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const product of products) map.set(product.id, product.name)
    for (const sale of sales) {
      for (const item of sale.items) {
        if (!map.has(item.productId)) map.set(item.productId, item.name)
      }
    }
    return Array.from(map, ([id, name]) => ({ id, name })).sort((a, b) =>
      a.name.localeCompare(b.name, "es")
    )
  }, [products, sales])

  const rangeError =
    fromDate && toDate && fromDate > toDate
      ? "La fecha «Desde» no puede ser posterior a la fecha «Hasta»."
      : null

  const filteredSales = useMemo(() => {
    if (rangeError) return []
    return [...sales]
      .filter((sale) => {
        if (productFilter !== "all" && !sale.items.some((item) => item.productId === productFilter)) {
          return false
        }
        return isWithinRange(sale.date, fromDate || undefined, toDate || undefined)
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
  }, [sales, productFilter, fromDate, toDate, rangeError])

  const filteredTotal = useMemo(
    () => roundMoney(filteredSales.reduce((sum, sale) => sum + sale.total, 0)),
    [filteredSales]
  )

  const hasFilters = productFilter !== "all" || fromDate !== "" || toDate !== ""
  const detailSale = detailId ? sales.find((sale) => sale.id === detailId) ?? null : null

  function clearFilters() {
    setProductFilter("all")
    setFromDate("")
    setToDate("")
  }

  function customerName(customerId: string | null): string | null {
    if (!customerId) return null
    return customers.find((customer) => customer.id === customerId)?.name ?? "Cliente eliminado"
  }

  function saleProductsSummary(sale: Sale): string {
    if (sale.items.length === 0) return "Sin productos"
    const first = sale.items[0].name
    if (sale.items.length === 1) return first
    return `${first} y ${sale.items.length - 1} más`
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Historial de ventas"
        description="Consulta, filtra y edita las ventas registradas en el punto de venta."
        actions={
          <Button asChild>
            <Link href="/sales/new">
              <Plus data-icon="inline-start" aria-hidden />
              Nueva venta
            </Link>
          </Button>
        }
      />

      <Card className="gap-4 py-4 shadow-none">
        <CardContent className="flex flex-col gap-4 px-4">
          {/* Filtros */}
          <div className="flex flex-col gap-3 xl:flex-row xl:items-end">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Label htmlFor="filtro-producto" className="text-xs text-muted-foreground">
                Producto
              </Label>
              <Select value={productFilter} onValueChange={setProductFilter}>
                <SelectTrigger id="filtro-producto" className="w-full">
                  <SelectValue placeholder="Todos los productos" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="all">Todos los productos</SelectItem>
                    {productOptions.map((option) => (
                      <SelectItem key={option.id} value={option.id}>
                        {option.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="filtro-desde" className="text-xs text-muted-foreground">
                  Desde
                </Label>
                <Input
                  id="filtro-desde"
                  type="date"
                  value={fromDate}
                  max={toDate || undefined}
                  onChange={(event) => setFromDate(event.target.value)}
                  className="w-[160px] tabular-nums"
                  aria-invalid={Boolean(rangeError)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="filtro-hasta" className="text-xs text-muted-foreground">
                  Hasta
                </Label>
                <Input
                  id="filtro-hasta"
                  type="date"
                  value={toDate}
                  min={fromDate || undefined}
                  onChange={(event) => setToDate(event.target.value)}
                  className="w-[160px] tabular-nums"
                  aria-invalid={Boolean(rangeError)}
                />
              </div>
              {hasFilters ? (
                <Button type="button" variant="ghost" onClick={clearFilters}>
                  <X data-icon="inline-start" aria-hidden />
                  Limpiar filtros
                </Button>
              ) : null}
            </div>
          </div>

          {rangeError ? (
            <p className="flex items-start gap-1.5 text-xs font-medium text-danger" role="alert">
              <CalendarX className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {rangeError}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>
              <span className="font-semibold text-foreground tabular-nums">{filteredSales.length}</span>{" "}
              {filteredSales.length === 1 ? "venta encontrada" : "ventas encontradas"}
              {hasFilters ? " con los filtros aplicados" : ""}
            </span>
            {filteredSales.length > 0 ? (
              <span>
                Total:{" "}
                <span className="font-semibold text-foreground tabular-nums">
                  {formatCurrency(filteredTotal)}
                </span>
              </span>
            ) : null}
          </div>

          {sales.length === 0 ? (
            <EmptyState
              icon={ReceiptText}
              title="Aún no hay ventas registradas"
              description="Cuando proceses tu primera venta en el punto de venta aparecerá aquí con su comprobante."
              action={
                <Button asChild>
                  <Link href="/sales/new">
                    <Plus data-icon="inline-start" aria-hidden />
                    Nueva venta
                  </Link>
                </Button>
              }
            />
          ) : rangeError ? (
            <EmptyState
              icon={CalendarX}
              title="Rango de fechas inválido"
              description={rangeError}
              action={
                <Button variant="outline" onClick={clearFilters}>
                  Restablecer filtros
                </Button>
              }
            />
          ) : filteredSales.length === 0 ? (
            <EmptyState
              icon={SearchX}
              title="Sin resultados"
              description="No se encontraron ventas para el producto y el rango de fechas seleccionados. Prueba ampliando el rango o limpiando los filtros."
              action={
                <Button variant="outline" onClick={clearFilters}>
                  Limpiar filtros
                </Button>
              }
            />
          ) : (
            <div className="scrollbar-thin overflow-x-auto rounded-lg border border-border">
              <Table className="min-w-[900px]">
                <TableHeader>
                  <TableRow className="bg-panel/60 hover:bg-panel/60">
                    <TableHead className="pl-4 text-xs text-muted-foreground">Venta</TableHead>
                    <TableHead className="text-xs text-muted-foreground">Fecha</TableHead>
                    <TableHead className="min-w-[200px] text-xs text-muted-foreground">Productos</TableHead>
                    <TableHead className="text-xs text-muted-foreground">Método</TableHead>
                    <TableHead className="text-xs text-muted-foreground">Vendedor</TableHead>
                    <TableHead className="text-right text-xs text-muted-foreground">Total</TableHead>
                    <TableHead className="pr-4 text-right text-xs text-muted-foreground">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredSales.map((sale) => {
                    const buyer = customerName(sale.customerId)
                    return (
                      <TableRow key={sale.id}>
                        <TableCell className="py-2.5 pl-4">
                          <button
                            type="button"
                            onClick={() => setDetailId(sale.id)}
                            className="font-mono text-xs font-medium text-foreground hover:text-primary hover:underline underline-offset-4"
                          >
                            {saleNumberLabel(sale.number)}
                          </button>
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                          {formatDateTime(sale.date)}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-0.5">
                            <span className="text-xs font-medium text-foreground">
                              {pluralize(sale.items.length, "producto", "productos")}
                            </span>
                            <span className="max-w-[240px] truncate text-[11px] text-muted-foreground">
                              {saleProductsSummary(sale)}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col items-start gap-1">
                            <PaymentBadge method={sale.paymentMethod} />
                            {buyer ? (
                              <span className="max-w-[170px] truncate text-[11px] text-muted-foreground">
                                {buyer}
                              </span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                          {sale.vendor}
                        </TableCell>
                        <TableCell className="text-right text-sm font-semibold whitespace-nowrap text-foreground tabular-nums">
                          {formatCurrency(sale.total)}
                        </TableCell>
                        <TableCell className="py-2.5 pr-4">
                          <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                            <Button
                              type="button"
                              variant="outline"
                              size="xs"
                              onClick={() => setDetailId(sale.id)}
                            >
                              <Eye data-icon="inline-start" aria-hidden />
                              Ver
                            </Button>
                            <Button variant="outline" size="xs" asChild>
                              <Link href={`/sales/${sale.id}/edit`}>
                                <Pencil data-icon="inline-start" aria-hidden />
                                Editar
                              </Link>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal de detalle */}
      <Dialog
        open={detailSale !== null}
        onOpenChange={(open) => {
          if (!open) setDetailId(null)
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="flex max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-xl flex-col gap-0 overflow-hidden p-0 sm:max-w-xl"
        >
          {detailSale ? (
            <>
              <DialogHeader className="shrink-0 gap-1 border-b border-border px-5 py-4 pr-14 text-left">
                <DialogTitle className="flex flex-wrap items-center gap-2 text-base font-semibold">
                  Venta <span className="font-mono">{saleNumberLabel(detailSale.number)}</span>
                  <PaymentBadge method={detailSale.paymentMethod} />
                </DialogTitle>
                <DialogDescription className="text-xs tabular-nums">
                  {formatDateTime(detailSale.date)} · Vendedor: {detailSale.vendor}
                </DialogDescription>
              </DialogHeader>

              <DialogClose asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Cerrar comprobante"
                  className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
                >
                  <X aria-hidden />
                </Button>
              </DialogClose>

              <div className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
                <div className="flex flex-col gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    Productos
                  </p>
                  <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
                    {detailSale.items.map((item) => (
                      <li
                        key={item.productId}
                        className="flex items-center justify-between gap-3 px-3 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-medium leading-snug text-foreground">{item.name}</p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                            {formatQuantity(item.quantity, item.unit)} ×{" "}
                            {formatCurrency(item.unitPrice)}
                            {item.unit === "kg" ? " /kg" : " c/u"}
                          </p>
                        </div>
                        <span className="shrink-0 text-sm font-semibold whitespace-nowrap text-foreground tabular-nums">
                          {formatCurrency(lineTotal(item))}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-panel/50 p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Total</span>
                    <span className="text-base font-semibold text-foreground tabular-nums">
                      {formatCurrency(detailSale.total)}
                    </span>
                  </div>
                  <Separator className="my-0.5" />
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Método de pago</span>
                    <span className="text-foreground">{detailSale.paymentMethod}</span>
                  </div>
                  {detailSale.paidMethod ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Abono recibido por</span>
                      <span className="text-foreground">{detailSale.paidMethod}</span>
                    </div>
                  ) : null}
                  {detailSale.customerId ? (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-muted-foreground">Cliente</span>
                      <span className="text-right text-foreground">
                        {customerName(detailSale.customerId)}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Monto cobrado</span>
                    <span className="text-foreground tabular-nums">
                      {formatCurrency(detailSale.amountPaid)}
                    </span>
                  </div>
                  {saleCredit(detailSale) > 0 ? (
                    <div className="flex items-center justify-between gap-2 border-t border-border pt-1.5 font-semibold text-warning">
                      <span>Saldo a fiado</span>
                      <span className="tabular-nums">{formatCurrency(saleCredit(detailSale))}</span>
                    </div>
                  ) : null}
                </div>

                {detailSale.note ? (
                  <div className="flex flex-col gap-1">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                      Nota
                    </p>
                    <p className="text-pretty rounded-md border border-border bg-panel/40 px-3 py-2 text-xs leading-relaxed text-foreground">
                      {detailSale.note}
                    </p>
                  </div>
                ) : null}
              </div>

              <DialogFooter className="flex-row flex-wrap items-center justify-end gap-2 border-t border-border bg-popover/70 px-5 py-3">
                <DialogClose asChild>
                  <Button type="button" variant="outline">
                    Cerrar
                  </Button>
                </DialogClose>
                <Button asChild>
                  <Link href={`/sales/${detailSale.id}/edit`}>
                    <Pencil data-icon="inline-start" aria-hidden />
                    Editar venta
                  </Link>
                </Button>
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
