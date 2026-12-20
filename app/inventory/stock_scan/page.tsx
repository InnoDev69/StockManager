"use client"

import { useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import {
  Barcode,
  History,
  Minus,
  Plus,
  ScanBarcode,
  TriangleAlert,
} from "lucide-react"
import { toast } from "sonner"
import { cn } from "cn"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { EmptyState, PageHeader } from "@/components/shared"
import { formatDateTime, formatQuantity, parseQuantityValue } from "@/lib/format"
import { useStockly } from "@/lib/store"
import type { SaleUnit } from "@/lib/types"

type ScanMode = "entrada" | "salida"

interface ScanEntry {
  id: string
  productId: string
  name: string
  barcode: string
  unit: SaleUnit
  mode: ScanMode
  quantity: number
  stockAfter: number
  date: string
}

function makeScanId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export default function StockScanPage() {
  const { products, adjustStock } = useStockly()

  const [mode, setMode] = useState<ScanMode>("entrada")
  const [quantity, setQuantity] = useState("1")
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [scans, setScans] = useState<ScanEntry[]>([])
  const scanInputRef = useRef<HTMLInputElement>(null)

  const unitSample = products.find((product) => product.unit === "unit")
  const kgSample = products.find((product) => product.unit === "kg")
  const samples = [unitSample, kgSample].filter((product) => product !== undefined)

  const entradaCount = scans.filter((scan) => scan.mode === "entrada").length
  const salidaCount = scans.filter((scan) => scan.mode === "salida").length
  const updatedProducts = new Set(scans.map((scan) => scan.productId)).size

  const summary = [
    {
      label: "Escaneos aplicados",
      value: String(scans.length),
      hint: scans.length > 0 ? "En esta sesión" : "Aún no hay escaneos",
      valueClassName: "text-foreground",
    },
    {
      label: "Entradas",
      value: String(entradaCount),
      hint: "Stock sumado con el lector",
      valueClassName: "text-primary",
    },
    {
      label: "Salidas",
      value: String(salidaCount),
      hint: "Stock restado con el lector",
      valueClassName: "text-danger",
    },
    {
      label: "Productos actualizados",
      value: String(updatedProducts),
      hint: "Productos distintos escaneados",
      valueClassName: "text-foreground",
    },
  ]

  function refocusScanner(select = false) {
    requestAnimationFrame(() => {
      const input = scanInputRef.current
      if (!input) return
      input.focus()
      if (select) input.select()
    })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const rawCode = code.trim()
    if (!rawCode) {
      setError("Escanea o escribe un código de barras para aplicar el movimiento.")
      refocusScanner()
      return
    }

    const product = products.find(
      (candidate) => candidate.barcode.trim().toLowerCase() === rawCode.toLowerCase()
    )
    if (!product) {
      const message = `No se encontró ningún producto con el código "${rawCode}".`
      setError(message)
      toast.error(message)
      refocusScanner(true)
      return
    }

    const parsedQuantity = parseQuantityValue(quantity, product.unit)
    if (!parsedQuantity.ok) {
      const message = `${product.name}: ${parsedQuantity.error}`
      setError(message)
      toast.error(message)
      refocusScanner()
      return
    }

    const result = adjustStock({
      productId: product.id,
      type: mode,
      value: parsedQuantity.value,
      reason: `Escaneo de código ${product.barcode}`,
    })
    if (!result.ok) {
      setError(result.error)
      toast.error(result.error)
      refocusScanner()
      return
    }

    const entry: ScanEntry = {
      id: makeScanId(),
      productId: product.id,
      name: product.name,
      barcode: product.barcode,
      unit: product.unit,
      mode,
      quantity: parsedQuantity.value,
      stockAfter: result.product.stock,
      date: new Date().toISOString(),
    }
    setScans((previous) => [entry, ...previous].slice(0, 60))
    setError(null)
    setCode("")
    toast.success(
      `${mode === "entrada" ? "Entrada" : "Salida"} de ${formatQuantity(
        parsedQuantity.value,
        product.unit
      )} · ${product.name} · Queda ${formatQuantity(result.product.stock, product.unit)}`
    )
    refocusScanner()
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Escaneo de stock"
        description="Usa el lector de código de barras para sumar o restar existencias al instante, respetando las reglas de unidad y kilogramo."
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/products/barcodes">
                <Barcode data-icon="inline-start" aria-hidden />
                Códigos de barras
              </Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/inventory">Ir al control de stock</Link>
            </Button>
          </>
        }
      />

      <section aria-label="Resumen de escaneos" className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
        {summary.map((item) => (
          <Card key={item.label} className="min-w-0 gap-2 py-4 shadow-none">
            <CardContent className="flex min-w-0 flex-col gap-1.5 px-4">
              <span className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                {item.label}
              </span>
              <span
                className={cn(
                  "block text-2xl leading-none font-semibold tracking-tight tabular-nums",
                  item.valueClassName
                )}
              >
                {item.value}
              </span>
              <span className="block text-xs leading-relaxed text-muted-foreground">{item.hint}</span>
            </CardContent>
          </Card>
        ))}
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
        <Card className="min-w-0 gap-4 py-4 shadow-none">
          <CardHeader className="gap-1 px-4">
            <CardTitle className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              <ScanBarcode className="size-3.5" aria-hidden />
              Lector de código de barras
            </CardTitle>
            <CardDescription className="text-xs">
              Escanea con el lector o escribe el código y presiona Enter. El campo se limpia y queda
              listo para el siguiente escaneo.
            </CardDescription>
          </CardHeader>
          <CardContent className="px-4">
            <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
              <Field>
                <FieldLabel id="escaneo-modo-label">Operación</FieldLabel>
                <ToggleGroup
                  type="single"
                  value={mode}
                  onValueChange={(value) => {
                    if (value === "entrada" || value === "salida") {
                      setMode(value)
                      setError(null)
                      refocusScanner()
                    }
                  }}
                  variant="outline"
                  aria-labelledby="escaneo-modo-label"
                  className="grid w-full grid-cols-2"
                >
                  <ToggleGroupItem
                    value="entrada"
                    className="gap-1.5 data-[state=on]:border-primary/40 data-[state=on]:bg-brand-soft data-[state=on]:text-primary"
                  >
                    <Plus className="size-3.5" aria-hidden />
                    Sumar stock
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="salida"
                    className="gap-1.5 data-[state=on]:border-danger/40 data-[state=on]:bg-danger-soft data-[state=on]:text-danger"
                  >
                    <Minus className="size-3.5" aria-hidden />
                    Restar stock
                  </ToggleGroupItem>
                </ToggleGroup>
              </Field>

              <Field>
                <FieldLabel htmlFor="escaneo-cantidad">Cantidad por escaneo</FieldLabel>
                <Input
                  id="escaneo-cantidad"
                  value={quantity}
                  onChange={(event) => {
                    setQuantity(event.target.value)
                    setError(null)
                  }}
                  inputMode="decimal"
                  placeholder="1"
                  autoComplete="off"
                  className="max-w-[200px] tabular-nums"
                />
                <FieldDescription className="text-xs">
                  Por unidad solo enteros (ej. 1 o 6). Por kg hasta 3 decimales (ej. 0,500 o 1,250).
                </FieldDescription>
              </Field>

              {error ? (
                <Alert variant="destructive" className="border-destructive/40 bg-danger-soft">
                  <TriangleAlert aria-hidden />
                  <AlertTitle>No se pudo aplicar el escaneo</AlertTitle>
                  <AlertDescription>{error}</AlertDescription>
                </Alert>
              ) : null}

              <Field>
                <FieldLabel htmlFor="escaneo-codigo">Código de barras</FieldLabel>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <div className="relative min-w-0 flex-1">
                    <ScanBarcode
                      className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                      aria-hidden
                    />
                    <Input
                      ref={scanInputRef}
                      id="escaneo-codigo"
                      value={code}
                      onChange={(event) => {
                        setCode(event.target.value)
                        if (error) setError(null)
                      }}
                      onKeyDown={(event) => {
                        if (
                          event.key === "Enter" &&
                          (event.nativeEvent.isComposing || event.keyCode === 229)
                        ) {
                          event.preventDefault()
                        }
                      }}
                      placeholder="Escanea o escribe el código…"
                      autoComplete="off"
                      autoFocus
                      enterKeyHint="done"
                      className="pl-9 font-mono text-base"
                      aria-describedby="escaneo-codigo-ayuda"
                    />
                  </div>
                  <Button type="submit" className="shrink-0 whitespace-nowrap">
                    <ScanBarcode data-icon="inline-start" aria-hidden />
                    Aplicar escaneo
                  </Button>
                </div>
                <FieldDescription id="escaneo-codigo-ayuda" className="text-xs">
                  El lector envía Enter automáticamente y registra el movimiento en el historial de
                  stock.
                </FieldDescription>
              </Field>

              {samples.length > 0 ? (
                <div className="flex flex-col gap-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    Probar con un código
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {samples.map((sample) => (
                      <Button
                        key={sample.id}
                        type="button"
                        variant="outline"
                        size="xs"
                        className="whitespace-nowrap"
                        onClick={() => {
                          setCode(sample.barcode)
                          setError(null)
                          refocusScanner()
                        }}
                      >
                        <span className="font-mono">{sample.barcode}</span>
                        <span className="text-muted-foreground">
                          · {sample.unit === "kg" ? "kilogramo" : "unidad"}
                        </span>
                      </Button>
                    ))}
                  </div>
                </div>
              ) : null}
            </form>
          </CardContent>
        </Card>

        <Card className="min-w-0 gap-4 py-4 shadow-none">
          <CardHeader className="flex flex-row items-start justify-between gap-2 px-4">
            <div className="flex min-w-0 flex-col gap-1">
              <CardTitle className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                <History className="size-3.5" aria-hidden />
                Escaneos de la sesión
              </CardTitle>
              <CardDescription className="text-xs">
                Movimientos aplicados con el lector en esta visita.
              </CardDescription>
            </div>
            {scans.length > 0 ? (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setScans([])}
                className="shrink-0 whitespace-nowrap text-muted-foreground hover:text-foreground"
              >
                Limpiar
              </Button>
            ) : null}
          </CardHeader>
          <CardContent className="px-4">
            {scans.length === 0 ? (
              <EmptyState
                icon={ScanBarcode}
                title="Sin escaneos todavía"
                description="Cuando apliques un código, verás aquí el producto, la cantidad y el stock resultante."
                className="py-8 md:py-10"
              />
            ) : (
              <ul className="scrollbar-thin flex max-h-[420px] flex-col divide-y divide-border overflow-y-auto">
                {scans.map((scan) => (
                  <li
                    key={scan.id}
                    className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">{scan.name}</p>
                      <p className="mt-0.5 font-mono text-[11px] break-all text-muted-foreground">
                        {scan.barcode}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                        {formatDateTime(scan.date)} · Queda {formatQuantity(scan.stockAfter, scan.unit)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums",
                        scan.mode === "entrada" ? "text-primary" : "text-danger"
                      )}
                    >
                      {scan.mode === "entrada" ? "+" : "−"} {formatQuantity(scan.quantity, scan.unit)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
