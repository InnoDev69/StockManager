"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckIcon,
  CircleCheckIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";
import { DatePickerField } from "@/components/shared/date-picker-field";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  createProduct,
  getApiErrorMessage,
  updateProduct,
} from "@/lib/api";
import {
  formatCurrency,
  formatQuantityShort,
  parsePriceInput,
  parseStockInput,
} from "@/lib/format";
import type { Product, ProductInput, SaleUnit } from "@/lib/types";
import { cn } from "@/lib/utils";

interface ProductFormProps {
  mode: "create" | "edit";
  product?: Product;
}

interface FormValues {
  name: string;
  description: string;
  barcode: string;
  price: string;
  stock: string;
  minStock: string;
  saleUnit: SaleUnit;
  expirationDate: string;
}

type FormErrorKey = keyof FormValues | "form";
type FormErrors = Partial<Record<FormErrorKey, string>>;

const EMPTY_FORM: FormValues = {
  name: "",
  description: "",
  barcode: "",
  price: "",
  stock: "",
  minStock: "",
  saleUnit: "unit",
  expirationDate: "",
};

function formFromProduct(product: Product): FormValues {
  return {
    name: product.name,
    description: product.description,
    barcode: product.barcode,
    price: String(product.price),
    stock: String(product.stock),
    minStock: String(product.min_stock),
    saleUnit: product.sale_unit,
    expirationDate: product.expiration_date ?? "",
  };
}

export function ProductForm({ mode, product }: ProductFormProps) {
  const router = useRouter();
  const [form, setForm] = useState<FormValues>(() =>
    mode === "edit" && product ? formFromProduct(product) : EMPTY_FORM,
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [createdProduct, setCreatedProduct] = useState<Product | null>(null);

  const priceParsed = parsePriceInput(form.price);
  const isPriceZero =
    form.price.trim() !== "" && priceParsed.ok && priceParsed.value === 0;
  const stockPreview = parseStockInput(form.stock, form.saleUnit, "el stock actual");
  const minStockPreview = parseStockInput(
    form.minStock,
    form.saleUnit,
    "el stock mínimo",
  );

  function updateField<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setForm((previous) => ({ ...previous, [key]: value }));
    setErrors((previous) => {
      if (!previous[key as FormErrorKey] && !previous.form) return previous;
      const next = { ...previous };
      delete next[key as FormErrorKey];
      delete next.form;
      return next;
    });
  }

  function handleUnitChange(next: SaleUnit | undefined) {
    if (!next || next === form.saleUnit) return;
    setForm((previous) => ({ ...previous, saleUnit: next }));
    setErrors({});
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors: FormErrors = {};

    const name = form.name.trim();
    if (!name) {
      nextErrors.name = "Ingresá el nombre del producto.";
    } else if (name.length < 2) {
      nextErrors.name = "El nombre debe tener al menos 2 caracteres.";
    }

    const barcode = form.barcode.trim();
    if (barcode && barcode.length < 3) {
      nextErrors.barcode = "El código de barras debe tener al menos 3 caracteres.";
    }

    const price = parsePriceInput(form.price);
    if (!price.ok) nextErrors.price = price.message;

    const stock = parseStockInput(form.stock, form.saleUnit, "el stock actual");
    if (!stock.ok) nextErrors.stock = stock.message;

    const minStock = parseStockInput(
      form.minStock,
      form.saleUnit,
      "el stock mínimo",
    );
    if (!minStock.ok) nextErrors.minStock = minStock.message;

    if (
      mode === "edit" &&
      product &&
      product.sale_unit === "kg" &&
      form.saleUnit === "unit"
    ) {
      if (stock.ok && !Number.isInteger(stock.value)) {
        nextErrors.stock =
          "El stock tiene decimales: ajustalo a un entero antes de pasar el producto a unidad";
      }
      if (minStock.ok && !Number.isInteger(minStock.value)) {
        nextErrors.minStock =
          "El stock mínimo tiene decimales: ajustalo a un entero antes de pasar el producto a unidad";
      }
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error("Revisá los campos marcados.");
      return;
    }

    if (!price.ok || !stock.ok || !minStock.ok) return;

    const input: ProductInput = {
      name,
      description: form.description.trim(),
      barcode,
      price: price.value,
      stock: stock.value,
      min_stock: minStock.value,
      sale_unit: form.saleUnit,
      expiration_date: form.expirationDate || null,
    };

    setSubmitting(true);
    try {
      if (mode === "create") {
        const created = await createProduct(input);
        setCreatedProduct(created);
        setForm(EMPTY_FORM);
        setErrors({});
        toast.success("Producto creado correctamente");
        if (typeof window !== "undefined") {
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      } else if (product) {
        await updateProduct(product.id, input);
        toast.success("Producto actualizado correctamente");
        router.push(`/products/${product.id}`);
      }
    } catch (error) {
      const message = getApiErrorMessage(error);
      setErrors({ form: message });
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  const stepValue = form.saleUnit === "kg" ? "0.001" : "1";
  const isEdit = mode === "edit" && Boolean(product);

  return (
    <div className="flex min-w-0 flex-col gap-4">
      {createdProduct ? (
        <Alert className="border-success/30 bg-success/10 text-success">
          <CircleCheckIcon />
          <AlertTitle>Producto creado correctamente</AlertTitle>
          <AlertDescription className="text-muted-foreground">
            <span className="font-medium text-foreground">
              {createdProduct.name}
            </span>{" "}
            se agregó al inventario con el código{" "}
            <span className="font-mono text-foreground">
              {createdProduct.barcode}
            </span>
            .{" "}
            <Link
              href={`/products/${createdProduct.id}`}
              className="font-medium text-brand underline-offset-4 hover:underline"
            >
              Ver producto creado
            </Link>
          </AlertDescription>
          <AlertAction>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={() => setCreatedProduct(null)}
              aria-label="Cerrar confirmación"
              className="text-muted-foreground hover:text-foreground"
            >
              <XIcon />
            </Button>
          </AlertAction>
        </Alert>
      ) : null}

      {errors.form ? (
        <Alert variant="destructive" className="border-danger/30 bg-danger/10">
          <TriangleAlertIcon />
          <AlertTitle>No se pudo guardar el producto</AlertTitle>
          <AlertDescription>{errors.form}</AlertDescription>
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
          <CardHeader className="border-b border-border px-4 py-3.5 sm:px-5">
            <CardTitle className="text-base font-semibold text-foreground">
              Datos del producto
            </CardTitle>
            <CardDescription className="text-sm text-muted-foreground">
              Completá la información básica. Los campos con{" "}
              <span className="text-danger">*</span> son obligatorios.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-5 p-4 sm:p-5">
            <FieldGroup className="gap-4">
              <div className="grid min-w-0 gap-4 md:grid-cols-2">
                <Field
                  className="md:col-span-2"
                  data-invalid={errors.name ? true : undefined}
                >
                  <FieldLabel htmlFor="product-name">
                    Nombre{" "}
                    <span className="text-danger" aria-hidden>
                      *
                    </span>
                    <span className="sr-only">(obligatorio)</span>
                  </FieldLabel>
                  <Input
                    id="product-name"
                    value={form.name}
                    onChange={(event) => updateField("name", event.target.value)}
                    placeholder="Ej.: Queso Cremoso"
                    maxLength={80}
                    autoComplete="off"
                    aria-invalid={errors.name ? true : undefined}
                    className="h-9 border-line-strong bg-glass"
                  />
                  {errors.name ? (
                    <FieldError>{errors.name}</FieldError>
                  ) : (
                    <FieldDescription>
                      Es el nombre que se muestra en el punto de venta.
                    </FieldDescription>
                  )}
                </Field>

                <Field
                  className="md:col-span-2"
                  data-invalid={errors.description ? true : undefined}
                >
                  <FieldLabel htmlFor="product-description">Descripción</FieldLabel>
                  <Textarea
                    id="product-description"
                    value={form.description}
                    onChange={(event) =>
                      updateField("description", event.target.value)
                    }
                    placeholder="Detalle breve del producto (opcional)"
                    rows={2}
                    maxLength={240}
                    aria-invalid={errors.description ? true : undefined}
                    className="min-h-16 border-line-strong bg-glass"
                  />
                </Field>

                <Field
                  data-invalid={errors.barcode ? true : undefined}
                >
                  <FieldLabel htmlFor="product-barcode">
                    Código de barras{" "}
                    <span className="font-normal text-muted-foreground">
                      (opcional)
                    </span>
                  </FieldLabel>
                  <Input
                    id="product-barcode"
                    value={form.barcode}
                    onChange={(event) =>
                      updateField("barcode", event.target.value)
                    }
                    placeholder={
                      isEdit ? product?.barcode : "PRD000001 o código EAN"
                    }
                    maxLength={40}
                    autoComplete="off"
                    aria-invalid={errors.barcode ? true : undefined}
                    className="h-9 border-line-strong bg-glass font-mono"
                  />
                  {errors.barcode ? (
                    <FieldError>{errors.barcode}</FieldError>
                  ) : (
                    <FieldDescription>
                      {isEdit
                        ? "Dejalo vacío para conservar el código actual. Si lo escribís, debe tener al menos 3 caracteres."
                        : "Si lo dejás vacío se genera automáticamente como PRD######. Si lo escribís, debe tener al menos 3 caracteres."}
                    </FieldDescription>
                  )}
                </Field>

                <Field data-invalid={errors.saleUnit ? true : undefined}>
                  <FieldLabel htmlFor="product-unit">Unidad de venta</FieldLabel>
                  <ToggleGroup
                    id="product-unit"
                    value={[form.saleUnit]}
                    onValueChange={(values) =>
                      handleUnitChange(values[0] as SaleUnit | undefined)
                    }
                    aria-label="Unidad de venta"
                    className="grid w-full grid-cols-2 gap-2"
                  >
                    <ToggleGroupItem
                      value="unit"
                      variant="outline"
                      className="h-9 w-full justify-center border-line-strong bg-glass aria-pressed:border-primary aria-pressed:bg-primary/15 aria-pressed:text-foreground"
                    >
                      Unidad
                    </ToggleGroupItem>
                    <ToggleGroupItem
                      value="kg"
                      variant="outline"
                      className="h-9 w-full justify-center border-line-strong bg-glass aria-pressed:border-primary aria-pressed:bg-primary/15 aria-pressed:text-foreground"
                    >
                      Kilogramo (kg)
                    </ToggleGroupItem>
                  </ToggleGroup>
                  <FieldDescription>
                    {form.saleUnit === "kg"
                      ? "Se vende por peso. Acepta hasta 3 decimales, por ejemplo 0,500 kg."
                      : "Se vende por unidad. Solo acepta cantidades enteras."}
                  </FieldDescription>
                </Field>

                <Field
                  data-invalid={errors.price ? true : undefined}
                >
                  <FieldLabel htmlFor="product-price">
                    Precio de venta{" "}
                    <span className="text-danger" aria-hidden>
                      *
                    </span>
                    <span className="sr-only">(obligatorio)</span>
                  </FieldLabel>
                  <div className="relative">
                    <span
                      className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground"
                      aria-hidden
                    >
                      $
                    </span>
                    <Input
                      id="product-price"
                      value={form.price}
                      onChange={(event) =>
                        updateField("price", event.target.value)
                      }
                      inputMode="decimal"
                      placeholder="0,00"
                      autoComplete="off"
                      aria-invalid={errors.price ? true : undefined}
                      className="h-9 border-line-strong bg-glass pl-7 tabular-nums"
                    />
                  </div>
                  {errors.price ? (
                    <FieldError>{errors.price}</FieldError>
                  ) : (
                    <FieldDescription>
                      {priceParsed.ok
                        ? `Se mostrará como ${formatCurrency(priceParsed.value)}${form.saleUnit === "kg" ? " por kg" : " por unidad"}.`
                        : "Podés usar coma o punto para los decimales. Ingresá 0 si no tiene precio."}
                    </FieldDescription>
                  )}
                </Field>

                <Field
                  data-invalid={errors.stock ? true : undefined}
                >
                  <FieldLabel htmlFor="product-stock">
                    Stock actual{" "}
                    <span className="text-danger" aria-hidden>
                      *
                    </span>
                    <span className="sr-only">(obligatorio)</span>
                  </FieldLabel>
                  <Input
                    id="product-stock"
                    type="text"
                    value={form.stock}
                    onChange={(event) => updateField("stock", event.target.value)}
                    inputMode={form.saleUnit === "kg" ? "decimal" : "numeric"}
                    step={stepValue}
                    min="0"
                    placeholder={form.saleUnit === "kg" ? "0,000" : "0"}
                    autoComplete="off"
                    aria-invalid={errors.stock ? true : undefined}
                    className="h-9 border-line-strong bg-glass tabular-nums"
                  />
                  {errors.stock ? (
                    <FieldError>{errors.stock}</FieldError>
                  ) : (
                    <FieldDescription>
                      {isEdit && product ? (
                        <>
                          Valor actual:{" "}
                          <span className="font-medium text-foreground tabular-nums">
                            {formatQuantityShort(
                              product.stock,
                              product.sale_unit,
                            )}
                          </span>
                          .{" "}
                          {stockPreview.ok ? (
                            <>
                              Se guardará como{" "}
                              <span className="font-medium text-foreground tabular-nums">
                                {formatQuantityShort(
                                  stockPreview.value,
                                  form.saleUnit,
                                )}
                              </span>
                              .
                            </>
                          ) : form.stock.trim() === "" ? (
                            "Ingresá un valor para actualizarlo."
                          ) : form.saleUnit === "kg" ? (
                            "Hasta 3 decimales; podés usar coma o punto."
                          ) : (
                            "Solo números enteros."
                          )}
                        </>
                      ) : stockPreview.ok && form.stock.trim() !== "" ? (
                        <>
                          Se guardará como{" "}
                          <span className="font-medium text-foreground tabular-nums">
                            {formatQuantityShort(
                              stockPreview.value,
                              form.saleUnit,
                            )}
                          </span>
                          .
                        </>
                      ) : form.saleUnit === "kg" ? (
                        "Hasta 3 decimales; podés usar coma o punto."
                      ) : (
                        "Solo números enteros."
                      )}
                    </FieldDescription>
                  )}
                </Field>

                <Field
                  data-invalid={errors.minStock ? true : undefined}
                >
                  <FieldLabel htmlFor="product-min-stock">
                    Stock mínimo{" "}
                    <span className="text-danger" aria-hidden>
                      *
                    </span>
                    <span className="sr-only">(obligatorio)</span>
                  </FieldLabel>
                  <Input
                    id="product-min-stock"
                    type="text"
                    value={form.minStock}
                    onChange={(event) =>
                      updateField("minStock", event.target.value)
                    }
                    inputMode={form.saleUnit === "kg" ? "decimal" : "numeric"}
                    step={stepValue}
                    min="0"
                    placeholder={form.saleUnit === "kg" ? "0,000" : "0"}
                    autoComplete="off"
                    aria-invalid={errors.minStock ? true : undefined}
                    className="h-9 border-line-strong bg-glass tabular-nums"
                  />
                  {errors.minStock ? (
                    <FieldError>{errors.minStock}</FieldError>
                  ) : (
                    <FieldDescription>
                      {isEdit && product ? (
                        <>
                          Valor actual:{" "}
                          <span className="font-medium text-foreground tabular-nums">
                            {formatQuantityShort(
                              product.min_stock,
                              product.sale_unit,
                            )}
                          </span>
                          .{" "}
                          {minStockPreview.ok ? (
                            <>
                              Se guardará como{" "}
                              <span className="font-medium text-foreground tabular-nums">
                                {formatQuantityShort(
                                  minStockPreview.value,
                                  form.saleUnit,
                                )}
                              </span>
                              .
                            </>
                          ) : form.minStock.trim() === "" ? (
                            "Ingresá un valor para actualizarlo."
                          ) : form.saleUnit === "kg" ? (
                            "Hasta 3 decimales; podés usar coma o punto."
                          ) : (
                            "Solo números enteros."
                          )}
                        </>
                      ) : minStockPreview.ok && form.minStock.trim() !== "" ? (
                        <>
                          Se guardará como{" "}
                          <span className="font-medium text-foreground tabular-nums">
                            {formatQuantityShort(
                              minStockPreview.value,
                              form.saleUnit,
                            )}
                          </span>
                          .
                        </>
                      ) : form.saleUnit === "kg" ? (
                        "Hasta 3 decimales; podés usar coma o punto."
                      ) : (
                        "Solo números enteros."
                      )}
                    </FieldDescription>
                  )}
                </Field>

                <Field
                  className="md:col-span-2"
                  data-invalid={errors.expirationDate ? true : undefined}
                >
                  <FieldLabel htmlFor="product-expiration">
                    Fecha de vencimiento{" "}
                    <span className="font-normal text-muted-foreground">
                      (opcional)
                    </span>
                  </FieldLabel>
                  <DatePickerField
                    id="product-expiration"
                    value={form.expirationDate}
                    onChange={(value) =>
                      updateField("expirationDate", value)
                    }
                    placeholder="Sin vencimiento"
                    invalid={Boolean(errors.expirationDate)}
                    triggerClassName="md:max-w-xs"
                  />
                  <FieldDescription>
                    El calendario se abre dentro de la pantalla. Dejalo vacío si
                    el producto no vence.
                  </FieldDescription>
                </Field>
              </div>
            </FieldGroup>

            {isPriceZero ? (
              <Alert className="border-warning/30 bg-warning/10 text-warning">
                <TriangleAlertIcon />
                <AlertTitle>El precio es $0,00</AlertTitle>
                <AlertDescription className="text-muted-foreground">
                  El producto se guardará sin precio de venta. Podés actualizarlo
                  más adelante desde la edición del producto.
                </AlertDescription>
              </Alert>
            ) : null}
          </CardContent>
        </Card>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
          <Link
            href={isEdit && product ? `/products/${product.id}` : "/products"}
            className={cn(
              buttonVariants({ variant: "outline", size: "lg" }),
              "h-10 justify-center border-line-strong bg-glass px-4",
            )}
          >
            Cancelar
          </Link>
          <Button
            type="submit"
            size="lg"
            disabled={submitting}
            className="h-10 gap-2 px-4"
          >
            <CheckIcon data-icon="inline-start" />
            {submitting
              ? "Guardando…"
              : mode === "create"
                ? "Crear producto"
                : "Guardar cambios"}
          </Button>
        </div>
      </form>
    </div>
  );
}
