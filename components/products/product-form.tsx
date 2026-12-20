"use client"

import { useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { CircleCheck, RotateCcw, Save, TriangleAlert } from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { formatDateTime, formatQuantity, parseDecimalInput, parseMoneyInput } from "@/lib/format"
import { useStockly } from "@/lib/store"
import { PRODUCT_CATEGORIES, type Product, type ProductInput, type SaleUnit } from "@/lib/types"
import { hasErrors, validateProductInput, type ProductErrors } from "@/lib/domain"

interface FormValues {
  name: string
  description: string
  barcode: string
  category: string
  price: string
  cost: string
  unit: SaleUnit
  stock: string
  minStock: string
}

interface ProductFormProps {
  mode: "create" | "edit"
  product?: Product
  cancelHref: string
  onSaved?: (product: Product) => void
}

function valuesFromProduct(product: Product): FormValues {
  return {
    name: product.name,
    description: product.description,
    barcode: product.barcode,
    category: product.category,
    price: String(product.price),
    cost: product.cost === null ? "" : String(product.cost),
    unit: product.unit,
    stock: String(product.stock),
    minStock: String(product.minStock),
  }
}

export function ProductForm({ mode, product, cancelHref, onSaved }: ProductFormProps) {
  const { settings, products, createProduct, updateProduct } = useStockly()
  const nameInputRef = useRef<HTMLInputElement>(null)

  const emptyValues = (): FormValues => ({
    name: "",
    description: "",
    barcode: "",
    category: "",
    price: "",
    cost: "",
    unit: "unit",
    stock: "0",
    minStock: String(settings.defaultMinStock),
  })

  const [values, setValues] = useState<FormValues>(() =>
    mode === "edit" && product ? valuesFromProduct(product) : emptyValues()
  )
  const [errors, setErrors] = useState<ProductErrors>({})
  const [created, setCreated] = useState<Product | null>(null)
  const [saved, setSaved] = useState(false)

  const isKg = values.unit === "kg"
  const parsedPrice = values.price.trim() === "" ? null : parseMoneyInput(values.price)
  const zeroPrice = parsedPrice === 0

  function update<K extends keyof FormValues>(field: K, value: FormValues[K]) {
    setValues((previous) => ({ ...previous, [field]: value }))
    setSaved(false)
    setErrors((previous) => {
      if (!(field in previous)) return previous
      const next = { ...previous }
      delete next[field as keyof ProductErrors]
      return next
    })
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const rawPrice = values.price.trim()
    const rawCost = values.cost.trim()
    const rawStock = values.stock.trim()
    const rawMinStock = values.minStock.trim()

    const price = rawPrice === "" || rawPrice.startsWith("-") ? null : parseMoneyInput(rawPrice)
    const cost = rawCost === "" || rawCost.startsWith("-") ? null : parseMoneyInput(rawCost)
    const stock = rawStock === "" ? null : parseDecimalInput(rawStock)
    const minStock = rawMinStock === "" ? null : parseDecimalInput(rawMinStock)

    // Se validan todos los campos de una vez para mostrar el panorama completo.
    const nextErrors: ProductErrors = {
      ...validateProductInput(
        {
          name: values.name,
          description: values.description,
          barcode: values.barcode,
          category: values.category,
          price: price ?? Number.NaN,
          cost,
          unit: values.unit,
          stock: stock ?? Number.NaN,
          minStock: minStock ?? Number.NaN,
        },
        products,
        product?.id
      ),
    }

    if (rawPrice === "") nextErrors.price = "El precio de venta es obligatorio"
    else if (rawPrice.startsWith("-")) nextErrors.price = "El precio no puede ser negativo"
    else if (price === null) nextErrors.price = "Ingresa un precio válido (ej. 4500 o 4.500,50)"

    if (rawCost.startsWith("-")) nextErrors.cost = "El costo no puede ser negativo"
    else if (rawCost !== "" && cost === null) nextErrors.cost = "Ingresa un costo válido"

    if (rawStock === "") nextErrors.stock = "Ingresa el stock inicial"
    else if (stock === null) nextErrors.stock = "Ingresa un stock válido"

    if (rawMinStock === "") nextErrors.minStock = "Ingresa el stock mínimo"
    else if (minStock === null) nextErrors.minStock = "Ingresa un stock mínimo válido"

    if (hasErrors(nextErrors)) {
      setErrors(nextErrors)
      toast.error("Revisa los campos marcados en rojo")
      return
    }

    const input: ProductInput = {
      name: values.name,
      description: values.description,
      barcode: values.barcode,
      category: values.category,
      price: price as number,
      cost,
      unit: values.unit,
      stock: stock as number,
      minStock: minStock as number,
    }

    if (mode === "create") {
      const result = createProduct(input)
      if (!result.ok) {
        setErrors(result.errors)
        toast.error("No se pudo crear el producto. Revisa los campos marcados.")
        return
      }
      setErrors({})
      setSaved(false)
      setCreated(result.product)
      setValues(emptyValues())
      toast.success("Producto creado correctamente")
      nameInputRef.current?.focus()
    } else if (product) {
      const result = updateProduct(product.id, input)
      if (!result.ok) {
        setErrors(result.errors)
        toast.error("No se pudo actualizar el producto. Revisa los campos marcados.")
        return
      }
      setErrors({})
      setSaved(true)
      toast.success("Producto actualizado correctamente")
      onSaved?.(result.product)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {created ? (
        <Alert className="border-primary/30 bg-brand-soft text-foreground [&>svg]:text-primary">
          <CircleCheck aria-hidden />
          <AlertTitle className="text-primary">Producto creado correctamente</AlertTitle>
          <AlertDescription className="text-muted-foreground">
            <div className="flex flex-col gap-1.5">
              <p>
                <span className="font-medium text-foreground">{created.name}</span> se agregó al inventario
                con el código <span className="font-mono text-xs text-foreground">{created.barcode}</span> y
                un stock inicial de{" "}
                <span className="font-medium text-foreground">
                  {formatQuantity(created.stock, created.unit)}
                </span>
                .
              </p>
              <span className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <Link
                  href={`/products/${created.id}`}
                  className="text-xs font-semibold text-primary hover:underline underline-offset-4"
                >
                  Ver producto
                </Link>
                <Link
                  href="/products"
                  className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline underline-offset-4"
                >
                  Ir al inventario
                </Link>
                <button
                  type="button"
                  onClick={() => setCreated(null)}
                  className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline underline-offset-4"
                >
                  Ocultar aviso
                </button>
              </span>
            </div>
          </AlertDescription>
        </Alert>
      ) : null}

      {mode === "edit" && saved ? (
        <Alert className="border-primary/30 bg-brand-soft text-foreground [&>svg]:text-primary">
          <CircleCheck aria-hidden />
          <AlertTitle className="text-primary">Cambios guardados</AlertTitle>
          <AlertDescription className="text-muted-foreground">
            El producto se actualizó correctamente y ya refleja la nueva información en todo el sistema.
          </AlertDescription>
        </Alert>
      ) : null}

      <Card className="max-w-4xl gap-5 py-5 shadow-none">
        <CardHeader className="px-5">
          <CardTitle className="text-base font-semibold">
            {mode === "create" ? "Datos del producto" : "Información del producto"}
          </CardTitle>
          <CardDescription className="text-xs">
            Los campos marcados con <span className="text-danger">*</span> son obligatorios. Los productos por
            kilogramo admiten hasta 3 decimales.
          </CardDescription>
        </CardHeader>
        <CardContent className="px-5">
          <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-5">
            <FieldGroup className="gap-4">
              <Field data-invalid={Boolean(errors.name)}>
                <FieldLabel htmlFor="producto-nombre">
                  Nombre <span className="text-danger">*</span>
                </FieldLabel>
                <Input
                  ref={nameInputRef}
                  id="producto-nombre"
                  value={values.name}
                  onChange={(event) => update("name", event.target.value)}
                  placeholder="Ej. Arroz blanco"
                  maxLength={80}
                  autoComplete="off"
                  aria-invalid={Boolean(errors.name)}
                />
                {errors.name ? <FieldError>{errors.name}</FieldError> : null}
              </Field>

              <Field data-invalid={Boolean(errors.description)}>
                <FieldLabel htmlFor="producto-descripcion">Descripción</FieldLabel>
                <Textarea
                  id="producto-descripcion"
                  value={values.description}
                  onChange={(event) => update("description", event.target.value)}
                  placeholder="Detalle breve del producto (opcional)"
                  rows={2}
                  maxLength={240}
                  aria-invalid={Boolean(errors.description)}
                />
                {errors.description ? <FieldError>{errors.description}</FieldError> : null}
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={Boolean(errors.barcode)}>
                  <FieldLabel htmlFor="producto-codigo">Código de barras</FieldLabel>
                  <Input
                    id="producto-codigo"
                    value={values.barcode}
                    onChange={(event) => update("barcode", event.target.value)}
                    placeholder="Opcional · PRD######"
                    maxLength={32}
                    autoComplete="off"
                    className="font-mono"
                    aria-invalid={Boolean(errors.barcode)}
                  />
                  {errors.barcode ? (
                    <FieldError>{errors.barcode}</FieldError>
                  ) : (
                    <FieldDescription className="text-xs">
                      Si lo dejas vacío se genera automáticamente con el formato <span className="font-mono">PRD######</span>.
                    </FieldDescription>
                  )}
                </Field>

                <Field data-invalid={Boolean(errors.category)}>
                  <FieldLabel htmlFor="producto-categoria">
                    Categoría <span className="text-danger">*</span>
                  </FieldLabel>
                  <Select
                    value={values.category}
                    onValueChange={(value) => update("category", value)}
                  >
                    <SelectTrigger
                      id="producto-categoria"
                      className="w-full"
                      aria-invalid={Boolean(errors.category)}
                    >
                      <SelectValue placeholder="Selecciona una categoría" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {PRODUCT_CATEGORIES.map((category) => (
                          <SelectItem key={category} value={category}>
                            {category}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                  {errors.category ? <FieldError>{errors.category}</FieldError> : null}
                </Field>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={Boolean(errors.price)}>
                  <FieldLabel htmlFor="producto-precio">
                    Precio de venta <span className="text-danger">*</span>
                  </FieldLabel>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                      $
                    </span>
                    <Input
                      id="producto-precio"
                      inputMode="decimal"
                      value={values.price}
                      onChange={(event) => update("price", event.target.value)}
                      placeholder="4500"
                      className="pl-7 tabular-nums"
                      autoComplete="off"
                      aria-invalid={Boolean(errors.price)}
                    />
                  </div>
                  {errors.price ? (
                    <FieldError>{errors.price}</FieldError>
                  ) : (
                    <FieldDescription className="text-xs">
                      {isKg ? "Precio por kilogramo." : "Precio por unidad."}
                    </FieldDescription>
                  )}
                </Field>

                <Field data-invalid={Boolean(errors.cost)}>
                  <FieldLabel htmlFor="producto-costo">Costo (opcional)</FieldLabel>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                      $
                    </span>
                    <Input
                      id="producto-costo"
                      inputMode="decimal"
                      value={values.cost}
                      onChange={(event) => update("cost", event.target.value)}
                      placeholder="3100"
                      className="pl-7 tabular-nums"
                      autoComplete="off"
                      aria-invalid={Boolean(errors.cost)}
                    />
                  </div>
                  {errors.cost ? (
                    <FieldError>{errors.cost}</FieldError>
                  ) : (
                    <FieldDescription className="text-xs">
                      Se usa para estimar el margen en reportes.
                    </FieldDescription>
                  )}
                </Field>
              </div>

              <Field data-invalid={Boolean(errors.unit)}>
                <FieldLabel id="producto-unidad-label">
                  Unidad de venta <span className="text-danger">*</span>
                </FieldLabel>
                <ToggleGroup
                  type="single"
                  value={values.unit}
                  onValueChange={(value) => {
                    if (value === "unit" || value === "kg") update("unit", value)
                  }}
                  variant="outline"
                  aria-labelledby="producto-unidad-label"
                  className="grid w-full grid-cols-2"
                >
                  <ToggleGroupItem
                    value="unit"
                    className="h-auto flex-col items-start gap-0.5 px-3 py-2 text-left whitespace-normal data-[state=on]:border-primary/40 data-[state=on]:bg-brand-soft data-[state=on]:text-primary"
                  >
                    <span className="text-sm font-medium">Unidad</span>
                    <span className="text-xs font-normal text-muted-foreground">
                      Solo enteros · ej. 3 u
                    </span>
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="kg"
                    className="h-auto flex-col items-start gap-0.5 px-3 py-2 text-left whitespace-normal data-[state=on]:border-primary/40 data-[state=on]:bg-brand-soft data-[state=on]:text-primary"
                  >
                    <span className="text-sm font-medium">Kilogramo</span>
                    <span className="text-xs font-normal text-muted-foreground">
                      Hasta 3 decimales · ej. 0,500 kg
                    </span>
                  </ToggleGroupItem>
                </ToggleGroup>
                {errors.unit ? <FieldError>{errors.unit}</FieldError> : null}
              </Field>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field data-invalid={Boolean(errors.stock)}>
                  <FieldLabel htmlFor="producto-stock">
                    {mode === "create" ? "Stock inicial" : "Stock actual"}{" "}
                    <span className="text-danger">*</span>
                  </FieldLabel>
                  <Input
                    id="producto-stock"
                    type="number"
                    inputMode={isKg ? "decimal" : "numeric"}
                    step={isKg ? "0.001" : "1"}
                    min="0"
                    value={values.stock}
                    onChange={(event) => update("stock", event.target.value)}
                    className="tabular-nums"
                    aria-invalid={Boolean(errors.stock)}
                  />
                  {errors.stock ? (
                    <FieldError>{errors.stock}</FieldError>
                  ) : (
                    <FieldDescription className="text-xs">
                      {isKg
                        ? "Se conservan hasta 3 decimales (ej. 4.500)."
                        : "Solo números enteros para productos por unidad."}
                    </FieldDescription>
                  )}
                </Field>

                <Field data-invalid={Boolean(errors.minStock)}>
                  <FieldLabel htmlFor="producto-stock-minimo">
                    Stock mínimo <span className="text-danger">*</span>
                  </FieldLabel>
                  <Input
                    id="producto-stock-minimo"
                    type="number"
                    inputMode={isKg ? "decimal" : "numeric"}
                    step={isKg ? "0.001" : "1"}
                    min="0"
                    value={values.minStock}
                    onChange={(event) => update("minStock", event.target.value)}
                    className="tabular-nums"
                    aria-invalid={Boolean(errors.minStock)}
                  />
                  {errors.minStock ? (
                    <FieldError>{errors.minStock}</FieldError>
                  ) : (
                    <FieldDescription className="text-xs">
                      Se genera una alerta cuando el stock llega a este valor o menos.
                    </FieldDescription>
                  )}
                </Field>
              </div>
            </FieldGroup>

            {zeroPrice ? (
              <Alert className="border-warning/30 bg-warning-soft text-warning [&>svg]:text-warning">
                <TriangleAlert aria-hidden />
                <AlertTitle className="text-warning">El precio es $0,00</AlertTitle>
                <AlertDescription className="text-warning/85">
                  Es solo un aviso: puedes guardar el producto sin precio de venta y actualizarlo más tarde.
                </AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-muted-foreground">
                {mode === "create"
                  ? "El producto quedará disponible de inmediato en el punto de venta."
                  : `Última actualización: ${product ? formatDateTime(product.updatedAt) : "—"}`}
              </p>
              <div className="flex flex-col-reverse gap-2 sm:flex-row">
                <Button type="button" variant="outline" asChild>
                  <Link href={cancelHref}>Cancelar</Link>
                </Button>
                {mode === "create" ? (
                  <Button type="button" variant="ghost" onClick={() => {
                    setValues(emptyValues())
                    setErrors({})
                  }}>
                    <RotateCcw data-icon="inline-start" aria-hidden />
                    Limpiar
                  </Button>
                ) : null}
                <Button type="submit">
                  <Save data-icon="inline-start" aria-hidden />
                  {mode === "create" ? "Crear producto" : "Guardar cambios"}
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
