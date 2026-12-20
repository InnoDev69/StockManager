"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Banknote,
  BookOpen,
  CircleCheck,
  Layers,
  Minus,
  PackagePlus,
  PackageSearch,
  Plus,
  Search,
  ShoppingCart,
  Smartphone,
  Trash2,
  TriangleAlert,
  X,
  type LucideIcon,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { EmptyState, StockPill } from "@/components/shared"
import {
  creditLimitError,
  customerDebt,
  mixedPaidError,
  quantitiesByProduct,
  saleNumberLabel,
} from "@/lib/domain"
import {
  formatCurrency,
  formatQuantity,
  parseMoneyInput,
  parseQuantity,
  pluralize,
  quantityToInput,
  roundMoney,
  roundQuantity,
  stockError,
} from "@/lib/format"
import { useStockly } from "@/lib/store"
import type {
  CashMethod,
  PaymentMethod,
  Product,
  Sale,
  SaleInput,
} from "@/lib/types"

interface CartLine {
  productId: string
  quantityInput: string
}

interface SaleEditorProps {
  mode: "create" | "edit"
  originalSale?: Sale
}

const PAYMENT_OPTIONS: Array<{
  value: PaymentMethod
  description: string
  icon: LucideIcon
}> = [
  { value: "Efectivo", description: "Pago completo en efectivo", icon: Banknote },
  { value: "Transferencia", description: "Pago completo por transferencia", icon: Smartphone },
  { value: "Fiado", description: "Todo el saldo queda a crédito", icon: BookOpen },
  { value: "Mixto", description: "Abono parcial y saldo fiado", icon: Layers },
]

function normalizeText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
}

export function SaleEditor({ mode, originalSale }: SaleEditorProps) {
  const router = useRouter()
  const { products, customers, state, createSale, updateSale } = useStockly()

  const [search, setSearch] = useState("")
  const [cart, setCart] = useState<CartLine[]>(() => {
    if (mode !== "edit" || !originalSale) return []
    return originalSale.items
      .filter((item) => products.some((product) => product.id === item.productId))
      .map((item) => ({
        productId: item.productId,
        quantityInput: quantityToInput(item.quantity, item.unit),
      }))
  })

  const [lastSale, setLastSale] = useState<Sale | null>(null)

  // Estado del modal de confirmación
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [method, setMethod] = useState<PaymentMethod>("Efectivo")
  const [customerId, setCustomerId] = useState<string | null>(null)
  const [customerAttempted, setCustomerAttempted] = useState(false)
  const [paidInput, setPaidInput] = useState("")
  const [paidAttempted, setPaidAttempted] = useState(false)
  const [paidMethod, setPaidMethod] = useState<CashMethod>("Efectivo")
  const [note, setNote] = useState("")
  const [forceCredit, setForceCredit] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  const restoredQty = useMemo(() => quantitiesByProduct(originalSale), [originalSale])

  function availableFor(product: Product): number {
    return roundQuantity(product.stock + (restoredQty.get(product.id) ?? 0))
  }

  const resolvedLines = useMemo(() => {
    return cart.flatMap((line) => {
      const product = products.find((candidate) => candidate.id === line.productId)
      if (!product) return []
      const available = roundQuantity(product.stock + (restoredQty.get(product.id) ?? 0))
      const parsed = parseQuantity(line.quantityInput, product.unit)
      const error = parsed.ok ? stockError(parsed.value, available, product.unit) : parsed.error
      const quantity = parsed.ok && !error ? parsed.value : 0
      const lineTotal = roundMoney(quantity * product.price)
      return [{ line, product, available, parsed, error, quantity, lineTotal }]
    })
  }, [cart, products, restoredQty])

  const total = useMemo(
    () => roundMoney(resolvedLines.reduce((sum, entry) => sum + entry.lineTotal, 0)),
    [resolvedLines]
  )
  const hasLineErrors = resolvedLines.some((entry) => entry.error !== null)
  const canCheckout = resolvedLines.length > 0 && !hasLineErrors && total > 0

  const filteredProducts = useMemo(() => {
    const term = normalizeText(search)
    return products
      .filter((product) => {
        if (!term) return true
        return (
          normalizeText(product.name).includes(term) ||
          normalizeText(product.barcode).includes(term) ||
          normalizeText(product.category).includes(term)
        )
      })
      .map((product) => ({
        product,
        available: roundQuantity(product.stock + (restoredQty.get(product.id) ?? 0)),
      }))
      .sort((a, b) => {
        const aOut = a.available <= 0 ? 1 : 0
        const bOut = b.available <= 0 ? 1 : 0
        if (aOut !== bOut) return aOut - bOut
        return a.product.name.localeCompare(b.product.name, "es")
      })
  }, [products, search, restoredQty])

  /* ── Carrito ──────────────────────────────────────────────── */

  function addProduct(product: Product) {
    const available = availableFor(product)
    if (available <= 0) {
      toast.error(`"${product.name}" está agotado`)
      return
    }
    const existing = cart.find((line) => line.productId === product.id)
    if (!existing) {
      const defaultInput =
        product.unit === "kg" ? quantityToInput(Math.min(1, available), "kg") : "1"
      setCart((previous) => [...previous, { productId: product.id, quantityInput: defaultInput }])
      setLastSale(null)
      return
    }
    const parsed = parseQuantity(existing.quantityInput, product.unit)
    const current = parsed.ok ? parsed.value : 0
    const next = roundQuantity(current + 1)
    if (next > available) {
      toast.error(`Stock insuficiente. Disponible: ${formatQuantity(available, product.unit)}`)
      return
    }
    setLineInput(product.id, quantityToInput(next, product.unit))
  }

  function setLineInput(productId: string, value: string) {
    setCart((previous) =>
      previous.map((line) => (line.productId === productId ? { ...line, quantityInput: value } : line))
    )
  }

  function removeLine(productId: string) {
    setCart((previous) => previous.filter((line) => line.productId !== productId))
  }

  function clearCart() {
    setCart([])
  }

  function stepUnitLine(product: Product, delta: number) {
    const line = cart.find((entry) => entry.productId === product.id)
    if (!line) return
    const available = availableFor(product)
    const parsed = parseQuantity(line.quantityInput, product.unit)
    const current = parsed.ok ? parsed.value : 0
    const next = Math.min(Math.max(1, Math.round(current + delta)), Math.floor(available))
    setLineInput(product.id, String(next))
  }

  /* ── Modal de confirmación ────────────────────────────────── */

  const isCreditMethod = method === "Fiado" || method === "Mixto"
  const selectedCustomer = customers.find((customer) => customer.id === customerId) ?? null

  const paidParsed = paidInput.trim() === "" ? null : parseMoneyInput(paidInput)
  const paidTouched = paidAttempted || paidInput.trim() !== ""
  const paidFieldError =
    method !== "Mixto" || !paidTouched
      ? null
      : paidInput.trim() === ""
        ? "Ingresa el monto abonado"
        : paidParsed === null
          ? "Ingresa un monto válido (ej. 20000 o 20.000,50)"
          : mixedPaidError(paidParsed, total)

  const paidSummaryValue =
    method === "Mixto" && paidParsed !== null && mixedPaidError(paidParsed, total) === null
      ? roundMoney(paidParsed)
      : null

  const creditSummary =
    method === "Fiado"
      ? total
      : method === "Mixto"
        ? paidSummaryValue !== null
          ? roundMoney(total - paidSummaryValue)
          : null
        : null

  const customerDebtNow = selectedCustomer
    ? customerDebt(state, selectedCustomer.id, originalSale?.id ?? null)
    : 0

  const liveCreditError =
    isCreditMethod && selectedCustomer && creditSummary !== null
      ? creditLimitError(selectedCustomer, customerDebtNow, creditSummary)
      : null

  const customerFieldError =
    isCreditMethod && (customerAttempted || false) && !customerId
      ? method === "Fiado"
        ? "Selecciona un cliente para registrar la venta fiada"
        : "Selecciona un cliente para el pago mixto"
      : null

  function openConfirm() {
    if (!canCheckout) return
    setConfirmOpen(true)
    setMethod("Efectivo")
    setCustomerId(null)
    setCustomerAttempted(false)
    setPaidInput("")
    setPaidAttempted(false)
    setPaidMethod("Efectivo")
    setForceCredit(false)
    setSubmitError(null)
    setNote(mode === "edit" && originalSale ? originalSale.note : "")
  }

  function handleMethodChange(value: string) {
    setMethod(value as PaymentMethod)
    setSubmitError(null)
    setForceCredit(false)
    setCustomerAttempted(false)
    setPaidAttempted(false)
  }

  function handleConfirm() {
    setSubmitError(null)
    let invalid = false

    if (isCreditMethod && !customerId) {
      setCustomerAttempted(true)
      invalid = true
    }
    if (method === "Mixto") {
      setPaidAttempted(true)
      if (paidFieldError) invalid = true
    }
    if (invalid) return

    const items = resolvedLines.map((entry) => ({
      productId: entry.product.id,
      quantity: entry.quantity,
    }))

    const input: SaleInput = {
      items,
      paymentMethod: method,
      customerId: isCreditMethod ? customerId : null,
      amountPaid: method === "Mixto" ? paidParsed : null,
      paidMethod: method === "Mixto" ? paidMethod : null,
      forceCredit,
      note,
    }

    const result =
      mode === "create"
        ? createSale(input)
        : originalSale
          ? updateSale(originalSale.id, input)
          : { ok: false as const, error: "La venta original ya no está disponible" }

    if (!result.ok) {
      setSubmitError(result.error)
      return
    }

    setConfirmOpen(false)

    if (mode === "create") {
      setLastSale(result.sale)
      setCart([])
      setSearch("")
      toast.success(`Venta ${saleNumberLabel(result.sale.number)} registrada correctamente`)
    } else {
      toast.success(`Venta ${saleNumberLabel(result.sale.number)} actualizada correctamente`)
      router.push(`/sales?venta=${result.sale.id}`)
    }
  }

  const lastSaleCustomer = lastSale?.customerId
    ? customers.find((customer) => customer.id === lastSale.customerId) ?? null
    : null

  return (
    <div className="flex flex-col gap-4">
      {lastSale ? (
        <Alert className="border-primary/30 bg-brand-soft text-foreground [&>svg]:text-primary">
          <CircleCheck aria-hidden />
          <AlertTitle className="text-primary">
            Venta {saleNumberLabel(lastSale.number)} registrada correctamente
          </AlertTitle>
          <AlertDescription className="text-muted-foreground">
            <div className="flex flex-col gap-1.5">
              <p>
                Total{" "}
                <span className="font-medium text-foreground tabular-nums">
                  {formatCurrency(lastSale.total)}
                </span>{" "}
                · {pluralize(lastSale.items.length, "producto", "productos")} · {lastSale.paymentMethod}
                {lastSaleCustomer ? ` · ${lastSaleCustomer.name}` : ""}. El stock se descontó del
                inventario.
              </p>
              <span className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <Link
                  href={`/sales?venta=${lastSale.id}`}
                  className="text-xs font-semibold text-primary hover:underline underline-offset-4"
                >
                  Ver comprobante
                </Link>
                <Link
                  href="/sales"
                  className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline underline-offset-4"
                >
                  Ir al historial
                </Link>
                <button
                  type="button"
                  onClick={() => setLastSale(null)}
                  className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline underline-offset-4"
                >
                  Ocultar aviso
                </button>
              </span>
            </div>
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(300px,340px)] xl:grid-cols-[minmax(0,1fr)_380px]">
        {/* Catálogo */}
        <Card className="min-w-0 gap-4 py-4 shadow-none">
          <CardHeader className="gap-1 px-4">
            <CardTitle className="text-sm font-semibold">Productos</CardTitle>
            <CardDescription className="text-xs">
              Toca un producto para agregarlo al carrito. Los productos por kg se pesan con hasta 3 decimales.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex min-w-0 flex-col gap-3 px-4">
            <div className="relative">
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
                autoFocus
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

            <p className="text-xs text-muted-foreground">
              <span className="font-semibold text-foreground tabular-nums">{filteredProducts.length}</span>{" "}
              {filteredProducts.length === 1 ? "producto disponible" : "productos disponibles"}
              {search.trim() ? ` para "${search.trim()}"` : ""}
            </p>

            {products.length === 0 ? (
              <EmptyState
                icon={PackagePlus}
                title="No hay productos"
                description="Agrega productos al inventario para poder venderlos desde el punto de venta."
                action={
                  <Button asChild>
                    <Link href="/products/new">Nuevo producto</Link>
                  </Button>
                }
              />
            ) : filteredProducts.length === 0 ? (
              <EmptyState
                icon={PackageSearch}
                title="Sin resultados"
                description={`No encontramos productos que coincidan con "${search.trim()}".`}
                action={
                  <Button variant="outline" onClick={() => setSearch("")}>
                    Limpiar búsqueda
                  </Button>
                }
              />
            ) : (
              <ul className="flex flex-col gap-2">
                {filteredProducts.map(({ product, available }) => {
                  const inCart = cart.find((line) => line.productId === product.id)
                  const out = available <= 0
                  const cartParsed = inCart ? parseQuantity(inCart.quantityInput, product.unit) : null
                  return (
                    <li key={product.id}>
                      <button
                        type="button"
                        onClick={() => addProduct(product)}
                        disabled={out}
                        aria-label={
                          out
                            ? `${product.name} agotado`
                            : `Agregar ${product.name} al carrito`
                        }
                        className={cn(
                          "flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          out
                            ? "cursor-not-allowed border-border/60 bg-panel/30 opacity-60"
                            : "border-border bg-panel/50 hover:border-primary/40 hover:bg-panel-2",
                          inCart && !out ? "border-primary/50 bg-brand-soft/40" : ""
                        )}
                      >
                        <span className="flex min-w-0 flex-col gap-1">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="text-sm font-medium leading-snug text-foreground">
                              {product.name}
                            </span>
                            {inCart ? (
                              <Badge
                                variant="secondary"
                                className="bg-primary/15 font-medium text-primary"
                              >
                                En carrito
                                {cartParsed?.ok
                                  ? ` · ${formatQuantity(cartParsed.value, product.unit)}`
                                  : ""}
                              </Badge>
                            ) : null}
                          </span>
                          <span className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted-foreground">
                            <span>{product.category}</span>
                            <span aria-hidden>·</span>
                            <span className="font-mono">{product.barcode}</span>
                          </span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          <span className="text-sm font-semibold whitespace-nowrap text-foreground tabular-nums">
                            {formatCurrency(product.price)}
                            {product.unit === "kg" ? (
                              <span className="text-[11px] font-normal text-muted-foreground"> /kg</span>
                            ) : null}
                          </span>
                          <StockPill
                            quantity={available}
                            minStock={product.minStock}
                            unit={product.unit}
                          />
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Carrito */}
        <Card className="min-w-0 gap-4 py-4 shadow-none md:sticky md:top-[72px]">
          <CardHeader className="flex items-start justify-between gap-2 px-4">
            <div className="flex min-w-0 flex-col gap-1">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <ShoppingCart className="size-4 text-primary" aria-hidden />
                Carrito
              </CardTitle>
              <CardDescription className="text-xs">
                {pluralize(resolvedLines.length, "producto", "productos")} en la venta
              </CardDescription>
            </div>
            {cart.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={clearCart}
                className="shrink-0 text-muted-foreground hover:text-danger"
              >
                <Trash2 data-icon="inline-start" aria-hidden />
                Vaciar
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="flex min-w-0 flex-col gap-3 px-4">
            {resolvedLines.length === 0 ? (
              <EmptyState
                icon={ShoppingCart}
                title="Carrito vacío"
                description="Selecciona productos de la lista para armar la venta."
                className="py-8 md:py-10"
              />
            ) : (
              <>
                <ul className="flex flex-col gap-2">
                  {resolvedLines.map(({ line, product, available, parsed, error, lineTotal }) => (
                    <li
                      key={product.id}
                      className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-panel/50 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium leading-snug text-foreground">
                            {product.name}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            {formatCurrency(product.price)}
                            {product.unit === "kg" ? " /kg" : " c/u"} · Disponible:{" "}
                            <span className="tabular-nums">
                              {formatQuantity(available, product.unit)}
                            </span>
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => removeLine(product.id)}
                          aria-label={`Quitar ${product.name} del carrito`}
                          className="shrink-0 text-muted-foreground hover:text-danger"
                        >
                          <X aria-hidden />
                        </Button>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        {product.unit === "unit" ? (
                          <div className="flex items-center gap-1">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon-sm"
                              onClick={() => stepUnitLine(product, -1)}
                              disabled={!parsed.ok || parsed.value <= 1}
                              aria-label={`Disminuir cantidad de ${product.name}`}
                            >
                              <Minus aria-hidden />
                            </Button>
                            <Input
                              value={line.quantityInput}
                              onChange={(event) => setLineInput(product.id, event.target.value)}
                              inputMode="numeric"
                              className="h-8 w-14 text-center text-sm tabular-nums"
                              aria-label={`Cantidad de ${product.name}`}
                              aria-invalid={Boolean(error)}
                              autoComplete="off"
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="icon-sm"
                              onClick={() => stepUnitLine(product, 1)}
                              disabled={!parsed.ok || parsed.value >= available}
                              aria-label={`Aumentar cantidad de ${product.name}`}
                            >
                              <Plus aria-hidden />
                            </Button>
                            <span className="ml-0.5 text-xs text-muted-foreground">u</span>
                          </div>
                        ) : (
                          <div className="flex min-w-0 items-center gap-2">
                            <div className="relative shrink-0">
                              <Input
                                value={line.quantityInput}
                                onChange={(event) => setLineInput(product.id, event.target.value)}
                                inputMode="decimal"
                                className="h-8 w-24 pr-7 text-right text-sm tabular-nums"
                                aria-label={`Cantidad en kilogramos de ${product.name}`}
                                aria-invalid={Boolean(error)}
                                autoComplete="off"
                              />
                              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                                kg
                              </span>
                            </div>
                            {parsed.ok && !error ? (
                              <span className="truncate text-[11px] text-muted-foreground tabular-nums">
                                {formatQuantity(parsed.value, "kg")}
                              </span>
                            ) : null}
                          </div>
                        )}

                        <span className="ml-auto shrink-0 text-sm font-semibold whitespace-nowrap text-foreground tabular-nums">
                          {formatCurrency(lineTotal)}
                        </span>
                      </div>

                      {product.unit === "kg" ? (
                        <p className="text-[11px] text-muted-foreground">
                          Acepta punto o coma: <span className="font-mono">1,25</span> ={" "}
                          <span className="tabular-nums">1,250 kg</span>
                        </p>
                      ) : null}

                      {error ? (
                        <p className="text-xs font-medium text-danger" role="alert">
                          {error}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>

                <Separator />

                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-muted-foreground">Productos</span>
                    <span className="font-medium text-foreground tabular-nums">
                      {pluralize(resolvedLines.length, "producto", "productos")}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 pt-1">
                    <span className="text-sm font-medium text-muted-foreground">Total</span>
                    <span
                      className="text-right font-semibold leading-none tracking-tight whitespace-nowrap text-foreground tabular-nums"
                      style={{ fontSize: "clamp(1.375rem, 2.2vw, 1.75rem)" }}
                    >
                      {formatCurrency(total)}
                    </span>
                  </div>
                </div>

                {hasLineErrors ? (
                  <p className="text-xs font-medium text-danger" role="alert">
                    Corrige las cantidades marcadas antes de continuar.
                  </p>
                ) : null}
                {!hasLineErrors && total <= 0 ? (
                  <p className="text-xs font-medium text-warning" role="alert">
                    El total debe ser mayor a $0,00 para procesar la venta.
                  </p>
                ) : null}

                <Button type="button" size="lg" className="w-full" onClick={openConfirm} disabled={!canCheckout}>
                  <CircleCheck data-icon="inline-start" aria-hidden />
                  {mode === "create" ? "Confirmar Venta" : "Guardar cambios"}
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modal de confirmación: cuerpo con scroll y pie siempre visible */}
      <Dialog
        open={confirmOpen}
        onOpenChange={(open) => {
          setConfirmOpen(open)
          if (!open) setSubmitError(null)
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="flex max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-xl flex-col gap-0 overflow-hidden p-0 sm:max-w-xl"
        >
          <DialogHeader className="shrink-0 gap-1 border-b border-border px-5 py-4 pr-14 text-left">
            <DialogTitle className="text-base font-semibold">
              {mode === "create" ? "Confirmar Venta" : "Confirmar cambios de la venta"}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {pluralize(resolvedLines.length, "producto", "productos")} · Total{" "}
              <span className="font-medium text-foreground tabular-nums">{formatCurrency(total)}</span>
            </DialogDescription>
          </DialogHeader>

          <DialogClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Cerrar"
              className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
            >
              <X aria-hidden />
            </Button>
          </DialogClose>

          <div className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
            {submitError ? (
              <Alert variant="destructive" className="border-destructive/40 bg-danger-soft">
                <TriangleAlert aria-hidden />
                <AlertTitle>No se pudo procesar la venta</AlertTitle>
                <AlertDescription>{submitError}</AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-col gap-2">
              <p
                id="metodo-pago-label"
                className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground"
              >
                Método de pago
              </p>
              <RadioGroup
                value={method}
                onValueChange={handleMethodChange}
                aria-labelledby="metodo-pago-label"
                className="grid grid-cols-2 gap-2"
              >
                {PAYMENT_OPTIONS.map((option) => {
                  const Icon = option.icon
                  const selected = method === option.value
                  return (
                    <label
                      key={option.value}
                      className={cn(
                        "flex cursor-pointer items-start gap-2.5 rounded-lg border p-2.5 transition-colors",
                        selected
                          ? "border-primary/50 bg-brand-soft/60"
                          : "border-border bg-panel/40 hover:bg-panel-2/70"
                      )}
                    >
                      <RadioGroupItem value={option.value} className="mt-0.5" />
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                          <Icon className="size-3.5 text-muted-foreground" aria-hidden />
                          {option.value}
                        </span>
                        <span className="text-xs leading-snug text-muted-foreground">
                          {option.description}
                        </span>
                      </span>
                    </label>
                  )
                })}
              </RadioGroup>
            </div>

            {isCreditMethod ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    Cliente
                  </p>
                  <Link
                    href="/customers"
                    className="text-xs font-medium text-primary hover:underline underline-offset-4"
                  >
                    Gestionar fiados
                  </Link>
                </div>

                {customers.length === 0 ? (
                  <p className="rounded-md border border-dashed border-border p-3 text-xs text-muted-foreground">
                    No hay clientes registrados. Crea uno en Fiados para vender a crédito.
                  </p>
                ) : (
                  <ScrollArea className="h-[176px] rounded-md border border-border">
                    <RadioGroup
                      value={customerId ?? ""}
                      onValueChange={(value) => {
                        setCustomerId(value)
                        setCustomerAttempted(false)
                        setSubmitError(null)
                        setForceCredit(false)
                      }}
                      aria-label="Seleccionar cliente"
                      className="gap-0 p-1.5"
                    >
                      {customers.map((customer) => {
                        const debt = customerDebt(state, customer.id, originalSale?.id ?? null)
                        const availableCredit = roundMoney(Math.max(0, customer.creditLimit - debt))
                        const selected = customerId === customer.id
                        return (
                          <label
                            key={customer.id}
                            className={cn(
                              "flex cursor-pointer items-start gap-2.5 rounded-md border px-2.5 py-2 transition-colors",
                              selected
                                ? "border-primary/40 bg-brand-soft/50"
                                : "border-transparent hover:bg-panel-2/70"
                            )}
                          >
                            <RadioGroupItem value={customer.id} className="mt-0.5" />
                            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                              <span className="flex items-center justify-between gap-2">
                                <span className="truncate text-sm font-medium text-foreground">
                                  {customer.name}
                                </span>
                                <span className="shrink-0 text-xs font-semibold text-foreground tabular-nums">
                                  {formatCurrency(debt)}
                                </span>
                              </span>
                              <span className="flex flex-wrap items-center gap-x-1.5 text-[11px] text-muted-foreground">
                                <span>{debt > 0 ? "Deuda actual" : "Sin deuda"}</span>
                                <span aria-hidden>·</span>
                                <span>
                                  Cupo disponible:{" "}
                                  <span className="tabular-nums">{formatCurrency(availableCredit)}</span>
                                </span>
                              </span>
                            </span>
                          </label>
                        )
                      })}
                    </RadioGroup>
                  </ScrollArea>
                )}

                {customerFieldError ? (
                  <p className="text-xs font-medium text-danger" role="alert">
                    {customerFieldError}
                  </p>
                ) : null}
              </div>
            ) : null}

            {method === "Mixto" ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <Field data-invalid={Boolean(paidFieldError)}>
                  <FieldLabel htmlFor="monto-abonado">
                    Monto abonado <span className="text-danger">*</span>
                  </FieldLabel>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                      $
                    </span>
                    <Input
                      id="monto-abonado"
                      inputMode="decimal"
                      value={paidInput}
                      onChange={(event) => {
                        setPaidInput(event.target.value)
                        setSubmitError(null)
                        setForceCredit(false)
                      }}
                      placeholder="20000"
                      className="pl-7 tabular-nums"
                      aria-invalid={Boolean(paidFieldError)}
                      autoComplete="off"
                    />
                  </div>
                  {paidFieldError ? (
                    <FieldError>{paidFieldError}</FieldError>
                  ) : (
                    <FieldDescription className="text-xs">
                      Mayor a $0,00 y menor a {formatCurrency(total)}.
                    </FieldDescription>
                  )}
                </Field>

                <Field>
                  <FieldLabel id="metodo-abono-label">Método del abono</FieldLabel>
                  <ToggleGroup
                    type="single"
                    value={paidMethod}
                    onValueChange={(value) => {
                      if (value === "Efectivo" || value === "Transferencia") {
                        setPaidMethod(value)
                        setSubmitError(null)
                        setForceCredit(false)
                      }
                    }}
                    variant="outline"
                    aria-labelledby="metodo-abono-label"
                    className="grid w-full grid-cols-2"
                  >
                    <ToggleGroupItem
                      value="Efectivo"
                      className="data-[state=on]:border-primary/40 data-[state=on]:bg-brand-soft data-[state=on]:text-primary"
                    >
                      Efectivo
                    </ToggleGroupItem>
                    <ToggleGroupItem
                      value="Transferencia"
                      className="data-[state=on]:border-primary/40 data-[state=on]:bg-brand-soft data-[state=on]:text-primary"
                    >
                      Transferencia
                    </ToggleGroupItem>
                  </ToggleGroup>
                </Field>
              </div>
            ) : null}

            <div className="flex flex-col gap-1.5 rounded-lg border border-border bg-panel/50 p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground">Total de la venta</span>
                <span className="font-medium text-foreground tabular-nums">{formatCurrency(total)}</span>
              </div>
              {method === "Mixto" ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Abonado ({paidMethod})</span>
                    <span className="text-foreground tabular-nums">
                      {paidSummaryValue !== null ? formatCurrency(paidSummaryValue) : "—"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 border-t border-border pt-1.5 font-semibold text-foreground">
                    <span>Saldo a fiado</span>
                    <span className="tabular-nums">
                      {creditSummary !== null ? formatCurrency(creditSummary) : "—"}
                    </span>
                  </div>
                </>
              ) : null}
              {method === "Fiado" ? (
                <div className="flex items-center justify-between gap-2 border-t border-border pt-1.5 font-semibold text-foreground">
                  <span>Saldo a fiado</span>
                  <span className="tabular-nums">{formatCurrency(total)}</span>
                </div>
              ) : null}
              {method === "Efectivo" ? (
                <p className="text-xs text-muted-foreground">
                  Se registra como pago completo en efectivo.
                </p>
              ) : null}
              {method === "Transferencia" ? (
                <p className="text-xs text-muted-foreground">
                  Se registra como pago completo por transferencia.
                </p>
              ) : null}
            </div>

            {liveCreditError ? (
              <Alert className="border-warning/30 bg-warning-soft text-warning [&>svg]:text-warning">
                <TriangleAlert aria-hidden />
                <AlertTitle className="text-warning">Cupo de crédito excedido</AlertTitle>
                <AlertDescription className="text-warning/85">
                  <p>{liveCreditError}</p>
                  <label className="mt-1 flex cursor-pointer items-center gap-2 text-xs font-medium text-warning">
                    <Checkbox
                      checked={forceCredit}
                      onCheckedChange={(checked) => {
                        setForceCredit(checked === true)
                        setSubmitError(null)
                      }}
                      className="border-warning/50 data-[state=checked]:border-warning data-[state=checked]:bg-warning data-[state=checked]:text-[#1c1303]"
                    />
                    Autorizar exceso de cupo (administradora)
                  </label>
                </AlertDescription>
              </Alert>
            ) : null}

            <Field>
              <FieldLabel htmlFor="nota-venta">Nota (opcional)</FieldLabel>
              <Input
                id="nota-venta"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Ej. El cliente paga el viernes"
                maxLength={120}
                autoComplete="off"
              />
            </Field>
          </div>

          <DialogFooter className="flex-row flex-wrap items-center justify-between gap-2 border-t border-border bg-popover/70 px-5 py-3 sm:justify-between">
            <div className="flex min-w-0 flex-col">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Total
              </span>
              <span className="text-lg font-semibold whitespace-nowrap text-foreground tabular-nums">
                {formatCurrency(total)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" onClick={() => setConfirmOpen(false)}>
                Cancelar
              </Button>
              <Button type="button" onClick={handleConfirm}>
                {mode === "create" ? "Procesar Venta" : "Guardar cambios"}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
