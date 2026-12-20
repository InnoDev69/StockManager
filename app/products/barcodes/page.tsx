"use client"

import { useMemo, useState, type FormEvent } from "react"
import Link from "next/link"
import { ArrowLeft, Barcode, PackagePlus, Pencil, RefreshCw, Save, Search, X } from "lucide-react"
import { toast } from "sonner"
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { EmptyState, PageHeader, UnitBadge } from "@/components/shared"
import { nextAutoBarcode } from "@/lib/domain"
import { pluralize } from "@/lib/format"
import { useStockly } from "@/lib/store"
import type { Product } from "@/lib/types"

const AUTO_BARCODE_PATTERN = /^PRD\d{6}$/i

export default function ProductBarcodesPage() {
  const { products, updateProductBarcode } = useStockly()

  const [search, setSearch] = useState("")
  const [editing, setEditing] = useState<Product | null>(null)
  const [codeInput, setCodeInput] = useState("")
  const [codeError, setCodeError] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return [...products]
      .filter((product) => {
        if (!term) return true
        return (
          product.name.toLowerCase().includes(term) ||
          product.barcode.toLowerCase().includes(term) ||
          product.category.toLowerCase().includes(term)
        )
      })
      .sort((a, b) => a.name.localeCompare(b.name, "es"))
  }, [products, search])

  const autoCount = products.filter((product) => AUTO_BARCODE_PATTERN.test(product.barcode.trim())).length

  function openEditor(product: Product) {
    setEditing(product)
    setCodeInput(product.barcode)
    setCodeError(null)
  }

  function closeEditor() {
    setEditing(null)
    setCodeError(null)
  }

  function regenerateCode() {
    const candidate = nextAutoBarcode(products)
    setCodeInput(candidate)
    setCodeError(null)
  }

  function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!editing) return
    const result = updateProductBarcode(editing.id, codeInput)
    if (!result.ok) {
      setCodeError(result.error)
      return
    }
    toast.success(
      result.unchanged
        ? `Se conservó el código actual de "${result.product.name}"`
        : `Código de barras de "${result.product.name}" actualizado a ${result.product.barcode}`
    )
    closeEditor()
  }

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        title="Códigos de barras"
        description="Revisa, corrige y regenera los códigos de tus productos para que el lector los encuentre sin errores."
        actions={
          <Button variant="outline" asChild>
            <Link href="/products">
              <ArrowLeft data-icon="inline-start" aria-hidden />
              Volver al inventario
            </Link>
          </Button>
        }
      />

      <Card className="gap-4 py-4 shadow-none">
        <CardHeader className="gap-1 px-4">
          <CardTitle className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            <Barcode className="size-3.5" aria-hidden />
            Catálogo de códigos
          </CardTitle>
          <CardDescription className="text-xs">
            {pluralize(products.length, "producto registrado", "productos registrados")} ·{" "}
            {pluralize(autoCount, "código automático PRD######", "códigos automáticos PRD######")}. Si un
            código no coincide con la etiqueta, edítalo o regenéralo.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4 px-4">
          <div className="relative min-w-0">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar por producto o código de barras…"
              className="pl-9"
              aria-label="Buscar códigos de barras"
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

          {products.length === 0 ? (
            <EmptyState
              icon={PackagePlus}
              title="Todavía no hay productos"
              description="Agrega productos al inventario para asignarles y administrar sus códigos de barras."
              action={
                <Button asChild>
                  <Link href="/products/new">Nuevo producto</Link>
                </Button>
              }
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Search}
              title="Sin resultados"
              description="Ningún producto coincide con la búsqueda. Prueba con otro nombre o código."
              action={
                <Button variant="outline" onClick={() => setSearch("")}>
                  Limpiar búsqueda
                </Button>
              }
            />
          ) : (
            <div className="scrollbar-thin overflow-x-auto rounded-lg border border-border">
              <Table className="min-w-[680px]">
                <TableHeader>
                  <TableRow className="bg-panel/60 hover:bg-panel/60">
                    <TableHead className="min-w-[240px] pl-4 text-xs text-muted-foreground">
                      Producto
                    </TableHead>
                    <TableHead className="min-w-[160px] text-xs text-muted-foreground">
                      Código de barras
                    </TableHead>
                    <TableHead className="text-xs whitespace-nowrap text-muted-foreground">
                      Unidad
                    </TableHead>
                    <TableHead className="pr-4 text-right text-xs whitespace-nowrap text-muted-foreground">
                      Acciones
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filtered.map((product) => (
                    <TableRow key={product.id}>
                      <TableCell className="min-w-[240px] py-3 pl-4 align-middle whitespace-normal">
                        <div className="flex flex-col gap-0.5">
                          <Link
                            href={`/products/${product.id}`}
                            className="text-pretty text-sm leading-snug font-medium text-foreground hover:text-primary hover:underline underline-offset-4"
                          >
                            {product.name}
                          </Link>
                          <span className="text-[11px] text-muted-foreground">{product.category}</span>
                        </div>
                      </TableCell>
                      <TableCell className="py-3 align-middle">
                        <span className="inline-flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs break-all text-foreground">
                            {product.barcode}
                          </span>
                          {AUTO_BARCODE_PATTERN.test(product.barcode.trim()) ? (
                            <Badge
                              variant="outline"
                              className="border-border bg-panel-2/60 font-sans text-[10px] font-medium text-muted-foreground"
                            >
                              Automático
                            </Badge>
                          ) : null}
                        </span>
                      </TableCell>
                      <TableCell className="py-3 align-middle whitespace-nowrap">
                        <UnitBadge unit={product.unit} />
                      </TableCell>
                      <TableCell
                        className="py-3 pr-4 align-middle whitespace-nowrap"
                        style={{ whiteSpace: "nowrap" }}
                      >
                        <div
                          className="flex items-center justify-end gap-1.5 whitespace-nowrap"
                          style={{ whiteSpace: "nowrap" }}
                        >
                          <Button
                            type="button"
                            variant="outline"
                            size="xs"
                            onClick={() => openEditor(product)}
                            className="whitespace-nowrap"
                            aria-label={`Editar código de barras de ${product.name}`}
                          >
                            <Pencil data-icon="inline-start" aria-hidden />
                            Editar código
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

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) closeEditor()
        }}
      >
        <DialogContent className="w-[calc(100%-1.5rem)] sm:max-w-md">
          {editing ? (
            <form noValidate onSubmit={handleSave} className="flex flex-col gap-4">
              <DialogHeader>
                <DialogTitle>Editar código de barras</DialogTitle>
                <DialogDescription>
                  <span className="font-medium text-foreground">{editing.name}</span> · Código actual{" "}
                  <span className="font-mono text-xs text-foreground">{editing.barcode}</span>
                </DialogDescription>
              </DialogHeader>

              <Field data-invalid={Boolean(codeError)}>
                <FieldLabel htmlFor="editar-codigo-barras">Código de barras</FieldLabel>
                <Input
                  id="editar-codigo-barras"
                  value={codeInput}
                  onChange={(event) => {
                    setCodeInput(event.target.value)
                    setCodeError(null)
                  }}
                  onFocus={(event) => event.currentTarget.select()}
                  maxLength={32}
                  placeholder="PRD######"
                  autoComplete="off"
                  autoFocus
                  className="font-mono"
                  aria-invalid={Boolean(codeError)}
                />
                {codeError ? (
                  <FieldError>{codeError}</FieldError>
                ) : (
                  <FieldDescription className="text-xs">
                    Si lo dejas vacío y guardas, se conserva el código actual. Puedes escribirlo o
                    escanear la etiqueta con un lector.
                  </FieldDescription>
                )}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={regenerateCode}
                    className="whitespace-nowrap"
                  >
                    <RefreshCw data-icon="inline-start" aria-hidden />
                    Regenerar PRD######
                  </Button>
                </div>
              </Field>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={closeEditor}>
                  Cancelar
                </Button>
                <Button type="submit">
                  <Save data-icon="inline-start" aria-hidden />
                  Guardar código
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
