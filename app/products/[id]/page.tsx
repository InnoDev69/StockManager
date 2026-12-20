"use client"

import { useMemo, useState, type ReactNode } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { ArrowLeft, Boxes, History, Pencil, PackageSearch, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { ProductForm } from "@/components/products/product-form"
import { ConfirmDialog, EmptyState, PageHeader, PaymentBadge, StockPill, UnitBadge } from "@/components/shared"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { saleNumberLabel } from "@/lib/domain"
import { formatCurrency, formatDateTime, formatQuantity, pluralize, roundMoney } from "@/lib/format"
import { useStockly } from "@/lib/store"

export default function ProductDetailPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { products, sales, deleteProduct } = useStockly()
  const [deleteOpen, setDeleteOpen] = useState(false)

  const id = Array.isArray(params.id) ? params.id[0] : params.id
  const product = products.find((candidate) => candidate.id === id)

  const productSales = useMemo(() => {
    if (!product) return []
    return sales
      .filter((sale) => sale.items.some((item) => item.productId === product.id))
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .slice(0, 6)
  }, [sales, product])

  if (!product) {
    return (
      <div className="flex flex-col">
        <PageHeader title="Producto no encontrado" description="El producto que buscas no existe o fue eliminado." />
        <EmptyState
          icon={PackageSearch}
          title="No encontramos este producto"
          description="Puede que lo hayas eliminado del inventario o que el enlace esté incompleto."
          action={
            <Button asChild>
              <Link href="/products">
                <ArrowLeft data-icon="inline-start" aria-hidden />
                Volver al inventario
              </Link>
            </Button>
          }
        />
      </div>
    )
  }

  const inventoryValue = roundMoney(product.stock * (product.cost ?? product.price))
  const margin =
    product.cost !== null && product.price > 0
      ? Math.round(((product.price - product.cost) / product.price) * 100)
      : null

  function handleDelete() {
    if (!product) return
    const name = product.name
    deleteProduct(product.id)
    setDeleteOpen(false)
    toast.success(`Producto "${name}" eliminado del inventario`)
    router.push("/products")
  }

  const facts: Array<{ label: string; value: ReactNode }> = [
    { label: "Categoría", value: product.category },
    {
      label: "Código de barras",
      value: <span className="font-mono text-xs">{product.barcode}</span>,
    },
    { label: "Unidad de venta", value: <UnitBadge unit={product.unit} /> },
    {
      label: "Precio de venta",
      value: (
        <span className="font-semibold tabular-nums">
          {formatCurrency(product.price)}
          {product.unit === "kg" ? <span className="font-normal text-muted-foreground"> /kg</span> : null}
        </span>
      ),
    },
    {
      label: "Costo",
      value: product.cost === null ? <span className="text-muted-foreground">Sin registrar</span> : <span className="tabular-nums">{formatCurrency(product.cost)}</span>,
    },
    {
      label: "Margen estimado",
      value: margin === null ? <span className="text-muted-foreground">—</span> : <span className="tabular-nums">{margin}%</span>,
    },
    {
      label: "Stock actual",
      value: <StockPill quantity={product.stock} minStock={product.minStock} unit={product.unit} />,
    },
    {
      label: "Stock mínimo",
      value: <span className="tabular-nums">{formatQuantity(product.minStock, product.unit)}</span>,
    },
    {
      label: "Valor en inventario",
      value: <span className="tabular-nums">{formatCurrency(inventoryValue)}</span>,
    },
    {
      label: "Registrado",
      value: <span className="tabular-nums">{formatDateTime(product.createdAt)}</span>,
    },
    {
      label: "Última actualización",
      value: <span className="tabular-nums">{formatDateTime(product.updatedAt)}</span>,
    },
  ]

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title={product.name}
        description={product.description || `${product.category} · ${product.barcode}`}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/products">
                <ArrowLeft data-icon="inline-start" aria-hidden />
                Volver al inventario
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="#editar-producto">
                <Pencil data-icon="inline-start" aria-hidden />
                Editar
              </Link>
            </Button>
            <Button
              variant="ghost"
              className="text-danger hover:bg-danger-soft hover:text-danger"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 data-icon="inline-start" aria-hidden />
              Eliminar
            </Button>
          </>
        }
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Ficha del producto */}
        <Card className="gap-4 py-4 shadow-none">
          <CardHeader className="px-4">
            <CardTitle className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              <Boxes className="size-3.5" aria-hidden />
              Ficha del producto
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4">
            <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
              {facts.map((fact) => (
                <div key={fact.label} className="flex min-w-0 flex-col gap-1 border-b border-border/60 pb-3">
                  <dt className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    {fact.label}
                  </dt>
                  <dd className="min-w-0 text-sm text-foreground">{fact.value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>

        {/* Ventas recientes del producto */}
        <Card className="gap-4 py-4 shadow-none">
          <CardHeader className="px-4">
            <CardTitle className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              <History className="size-3.5" aria-hidden />
              Últimas ventas de este producto
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4">
            {productSales.length === 0 ? (
              <EmptyState
                icon={History}
                title="Sin ventas registradas"
                description="Cuando vendas este producto, sus movimientos aparecerán aquí."
                className="py-8 md:py-10"
              />
            ) : (
              <div className="scrollbar-thin overflow-x-auto">
                <Table className="min-w-[420px]">
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="pl-0 text-xs text-muted-foreground">Venta</TableHead>
                      <TableHead className="text-xs text-muted-foreground">Fecha</TableHead>
                      <TableHead className="text-right text-xs text-muted-foreground">Cantidad</TableHead>
                      <TableHead className="pr-0 text-right text-xs text-muted-foreground">Total</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {productSales.map((sale) => {
                      const item = sale.items.find((entry) => entry.productId === product.id)
                      if (!item) return null
                      return (
                        <TableRow key={sale.id}>
                          <TableCell className="py-2 pl-0">
                            <div className="flex flex-col gap-0.5">
                              <Link
                                href={`/sales?venta=${sale.id}`}
                                className="font-mono text-xs font-medium text-foreground hover:text-primary hover:underline underline-offset-4"
                              >
                                {saleNumberLabel(sale.number)}
                              </Link>
                              <span className="w-fit">
                                <PaymentBadge method={sale.paymentMethod} />
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-muted-foreground tabular-nums">
                            {formatDateTime(sale.date)}
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right text-xs font-medium text-foreground tabular-nums">
                            {formatQuantity(item.quantity, item.unit)}
                          </TableCell>
                          <TableCell className="pr-0 text-right text-xs font-semibold text-foreground tabular-nums">
                            {formatCurrency(roundMoney(item.quantity * item.unitPrice))}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
            <p className="mt-3 text-xs text-muted-foreground">
              {pluralize(
                sales.filter((sale) => sale.items.some((item) => item.productId === product.id)).length,
                "venta histórica registrada",
                "ventas históricas registradas"
              )}{" "}
              · {pluralize(productSales.length, "mostrada", "mostradas")}.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Formulario de edición */}
      <section id="editar-producto" aria-label="Editar producto" className="scroll-mt-20">
        <ProductForm key={product.id} mode="edit" product={product} cancelHref="/products" />
      </section>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`¿Eliminar "${product.name}"?`}
        description="Se quitará del inventario y del punto de venta. Las ventas registradas conservarán el nombre y el importe del producto."
        confirmLabel="Eliminar producto"
        destructive
        onConfirm={handleDelete}
      />
    </div>
  )
}
