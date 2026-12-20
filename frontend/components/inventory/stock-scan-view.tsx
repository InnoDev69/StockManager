"use client";

import { useMemo, useRef, useState } from "react";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BoxesIcon,
  CircleCheckIcon,
  PackageIcon,
  ScaleIcon,
  ScanBarcodeIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/shared/stat-card";
import { StockStatusBadge } from "@/components/shared/status-badges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldDescription, FieldLabel, FieldTitle } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  adjustProductStock,
  getApiErrorMessage,
  getProductByBarcode,
} from "@/lib/api";
import {
  formatKg,
  formatQuantity,
  formatQuantityShort,
  formatStockDisponible,
  needsStockAlert,
  parseQuantityInput,
  round3,
} from "@/lib/format";
import { useProducts } from "@/lib/hooks";
import type { Product, SaleUnit } from "@/lib/types";
import { cn } from "@/lib/utils";

type Direction = "add" | "remove";
type AlertChange = "triggered" | "cleared" | "none";

interface ScanMovement {
  id: number;
  productId: number;
  productName: string;
  barcode: string;
  quantity: number;
  unit: SaleUnit;
  resultStock: number;
  alertChange: AlertChange;
  time: Date;
}

interface ScanFeedback {
  tone: "success" | "warning";
  message: string;
}

function isComposingEnter(event: React.KeyboardEvent<HTMLInputElement>): boolean {
  return event.key === "Enter" && (event.nativeEvent.isComposing || event.keyCode === 229);
}

function formatSignedQuantity(value: number, unit: SaleUnit): string {
  if (value === 0) return formatQuantity(0, unit);
  const sign = value > 0 ? "+" : "−";
  return `${sign}${formatQuantity(Math.abs(value), unit)}`;
}

function formatSignedKg(value: number): string {
  if (value === 0) return `${formatKg(0)} kg`;
  const sign = value > 0 ? "+" : "−";
  return `${sign}${formatKg(Math.abs(value))} kg`;
}

export function StockScanView() {
  const { data: productsPage, isLoading } = useProducts({
    limit: 250,
    sort: "name",
    order: "asc",
  });
  const products = useMemo(() => productsPage?.data ?? [], [productsPage]);

  const barcodeRef = useRef<HTMLInputElement>(null);
  const quantityRef = useRef<HTMLInputElement>(null);

  const [direction, setDirection] = useState<Direction>("add");
  const [barcodeInput, setBarcodeInput] = useState("");
  const [quantityInput, setQuantityInput] = useState("1");
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [movements, setMovements] = useState<ScanMovement[]>([]);

  const matchedProduct = useMemo<Product | null>(() => {
    const code = barcodeInput.trim().toLowerCase();
    if (!code) return null;
    return (
      products.find((product) => product.barcode.trim().toLowerCase() === code) ??
      null
    );
  }, [barcodeInput, products]);

  const alertCount = products.filter(needsStockAlert).length;

  const distinctCount = useMemo(
    () => new Set(movements.map((movement) => movement.productId)).size,
    [movements],
  );
  const unitsNet = useMemo(
    () =>
      movements
        .filter((movement) => movement.unit === "unit")
        .reduce((acc, movement) => acc + movement.quantity, 0),
    [movements],
  );
  const kgNet = useMemo(
    () =>
      round3(
        movements
          .filter((movement) => movement.unit === "kg")
          .reduce((acc, movement) => acc + movement.quantity, 0),
      ),
    [movements],
  );

  function focusBarcode() {
    requestAnimationFrame(() => {
      barcodeRef.current?.focus();
      barcodeRef.current?.select();
    });
  }

  function handleDirectionChange(next: Direction) {
    setDirection(next);
    if (barcodeInput.trim() && quantityRef.current) {
      quantityRef.current.focus();
      quantityRef.current.select();
    }
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setFeedback(null);

    const code = barcodeInput.trim();
    if (!code) {
      setError("Escaneá o ingresá un código de barras.");
      focusBarcode();
      return;
    }

    setSubmitting(true);
    try {
      const product = await getProductByBarcode(code);
      if (!product) {
        setError(`No se encontró un producto con el código «${code}».`);
        focusBarcode();
        return;
      }

      const parsed = parseQuantityInput(quantityInput, product.sale_unit);
      if (!parsed.ok) {
        setError(parsed.message);
        quantityRef.current?.focus();
        quantityRef.current?.select();
        return;
      }

      const signedQty = direction === "add" ? parsed.value : -parsed.value;
      const wasAlert = needsStockAlert(product);
      const updated = await adjustProductStock(product.id, signedQty);
      const isAlert = needsStockAlert(updated);
      const alertChange: AlertChange =
        !wasAlert && isAlert
          ? "triggered"
          : wasAlert && !isAlert
            ? "cleared"
            : "none";

      setMovements((current) => [
        {
          id: Date.now() + current.length,
          productId: updated.id,
          productName: updated.name,
          barcode: updated.barcode,
          quantity: signedQty,
          unit: updated.sale_unit,
          resultStock: updated.stock,
          alertChange,
          time: new Date(),
        },
        ...current,
      ]);

      const baseMessage = `${updated.name}: stock actualizado a ${formatStockDisponible(updated.stock, updated.sale_unit)} (${formatSignedQuantity(signedQty, updated.sale_unit)}).`;
      if (alertChange === "triggered") {
        setFeedback({
          tone: "warning",
          message: `${baseMessage} Quedó en alerta de stock bajo (mínimo ${formatQuantityShort(updated.min_stock, updated.sale_unit)}).`,
        });
      } else if (alertChange === "cleared") {
        setFeedback({
          tone: "success",
          message: `${baseMessage} Se despejó la alerta de stock bajo.`,
        });
      } else if (isAlert) {
        setFeedback({
          tone: "warning",
          message: `${baseMessage} Sigue en alerta de stock bajo.`,
        });
      } else {
        setFeedback({ tone: "success", message: baseMessage });
      }

      setBarcodeInput("");
      setQuantityInput("1");
      focusBarcode();
    } catch (caught) {
      setError(getApiErrorMessage(caught));
      focusBarcode();
    } finally {
      setSubmitting(false);
    }
  }

  const unitSuffix = matchedProduct
    ? matchedProduct.sale_unit === "kg"
      ? "kg"
      : "u"
    : "";

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <PageHeader
        title="Escaneo de stock"
        description="Escaneá o ingresá un código de barras para sumar o restar stock. Los productos por unidad aceptan enteros y los productos por kilogramo hasta 3 decimales."
        backHref="/inventory"
        backLabel="Volver al stock"
      />

      <section
        aria-label="Resumen del escaneo"
        className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="PRODUCTOS DISTINTOS"
          value={distinctCount}
          hint="Productos diferentes ajustados en esta sesión."
          icon={PackageIcon}
          tone="accent"
        />
        <StatCard
          label="UNIDADES"
          value={
            <span className="tabular-nums">
              {unitsNet > 0 ? "+" : unitsNet < 0 ? "−" : ""}
              {Math.abs(unitsNet)}
            </span>
          }
          hint="Movimiento neto de productos por unidad."
          icon={BoxesIcon}
          tone="brand"
        />
        <StatCard
          label="KILOS"
          value={<span className="tabular-nums">{formatSignedKg(kgNet)}</span>}
          hint="Movimiento neto de productos por kilogramo."
          icon={ScaleIcon}
          tone="accent"
        />
        <StatCard
          label="ALERTAS DE STOCK"
          value={
            isLoading && !productsPage ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              alertCount
            )
          }
          hint="Productos en o por debajo del stock mínimo."
          icon={TriangleAlertIcon}
          tone={alertCount > 0 ? "warning" : "success"}
        />
      </section>

      <Card className="min-w-0 border border-border bg-card p-4 ring-0 sm:p-5">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex min-w-0 items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-foreground">
                Escanear producto
              </h2>
              <p className="mt-0.5 text-sm text-pretty text-muted-foreground">
                El lector envía Enter al terminar: el ajuste se aplica al instante
                con la cantidad indicada.
              </p>
            </div>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
              <ScanBarcodeIcon className="size-4" aria-hidden />
            </span>
          </div>

          <form onSubmit={handleSubmit} className="flex min-w-0 flex-col gap-3">
            <Field>
              <FieldLabel htmlFor="scan-barcode">Código de barras</FieldLabel>
              <div className="relative min-w-0">
                <ScanBarcodeIcon
                  className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden
                />
                <Input
                  ref={barcodeRef}
                  id="scan-barcode"
                  value={barcodeInput}
                  onChange={(event) => {
                    setBarcodeInput(event.target.value);
                    setError(null);
                  }}
                  onKeyDown={(event) => {
                    if (isComposingEnter(event)) event.preventDefault();
                  }}
                  placeholder="Escaneá o escribí el código y presioná Enter…"
                  autoComplete="off"
                  autoFocus
                  spellCheck={false}
                  inputMode="text"
                  aria-invalid={error ? true : undefined}
                  className="h-11 border-line-strong bg-glass pl-9 font-mono"
                />
              </div>
            </Field>

            <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,180px)_auto] md:items-end">
              <Field>
                <FieldTitle>Operación</FieldTitle>
                <div
                  role="group"
                  aria-label="Operación de stock"
                  className="grid h-11 grid-cols-2 gap-1 rounded-lg border border-line-strong bg-glass p-1"
                >
                  <button
                    type="button"
                    aria-pressed={direction === "add"}
                    onClick={() => handleDirectionChange("add")}
                    className={cn(
                      "inline-flex h-full items-center justify-center gap-1.5 rounded-md px-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      direction === "add"
                        ? "bg-success/15 text-success ring-1 ring-success/30"
                        : "text-muted-foreground hover:bg-panel hover:text-foreground",
                    )}
                  >
                    <ArrowUpIcon className="size-4" aria-hidden />
                    Sumar
                  </button>
                  <button
                    type="button"
                    aria-pressed={direction === "remove"}
                    onClick={() => handleDirectionChange("remove")}
                    className={cn(
                      "inline-flex h-full items-center justify-center gap-1.5 rounded-md px-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      direction === "remove"
                        ? "bg-danger/15 text-danger ring-1 ring-danger/30"
                        : "text-muted-foreground hover:bg-panel hover:text-foreground",
                    )}
                  >
                    <ArrowDownIcon className="size-4" aria-hidden />
                    Restar
                  </button>
                </div>
              </Field>

              <Field>
                <FieldLabel htmlFor="scan-quantity">
                  Cantidad
                  {matchedProduct?.sale_unit === "unit" ? (
                    <span className="font-normal text-muted-foreground"> (entera)</span>
                  ) : matchedProduct?.sale_unit === "kg" ? (
                    <span className="font-normal text-muted-foreground">
                      {" "}
                      (hasta 3 decimales)
                    </span>
                  ) : null}
                </FieldLabel>
                <div className="relative min-w-0">
                  <Input
                    ref={quantityRef}
                    id="scan-quantity"
                    value={quantityInput}
                    onChange={(event) => {
                      setQuantityInput(event.target.value);
                      setError(null);
                    }}
                    onKeyDown={(event) => {
                      if (isComposingEnter(event)) event.preventDefault();
                    }}
                    onFocus={(event) => event.target.select()}
                    placeholder={matchedProduct?.sale_unit === "kg" ? "1,250" : "1"}
                    inputMode="decimal"
                    autoComplete="off"
                    aria-invalid={error ? true : undefined}
                    className={cn(
                      "h-11 border-line-strong bg-glass tabular-nums",
                      unitSuffix && "pr-10",
                    )}
                  />
                  {unitSuffix ? (
                    <span
                      className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm font-medium text-muted-foreground"
                      aria-hidden
                    >
                      {unitSuffix}
                    </span>
                  ) : null}
                </div>
              </Field>

              <Button
                type="submit"
                size="lg"
                className="h-11 gap-2 px-4 md:min-w-36"
                disabled={submitting}
              >
                {direction === "add" ? (
                  <ArrowUpIcon data-icon="inline-start" />
                ) : (
                  <ArrowDownIcon data-icon="inline-start" />
                )}
                {submitting ? "Aplicando…" : "Aplicar ajuste"}
              </Button>
            </div>

            <FieldDescription>
              {matchedProduct
                ? matchedProduct.sale_unit === "kg"
                  ? "Producto por kilogramo: podés usar coma o punto, hasta 3 decimales (ej.: 1,250 o 0.75)."
                  : "Producto por unidad: la cantidad debe ser un número entero."
                : "Podés usar coma o punto para los productos por kilogramo. La cantidad nunca puede dejar el stock en negativo."}
            </FieldDescription>
          </form>

          {error ? (
            <Alert variant="destructive" className="border-danger/30 bg-danger/10">
              <TriangleAlertIcon />
              <AlertTitle>No se pudo aplicar el ajuste</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          {feedback ? (
            <div
              role="status"
              className={cn(
                "flex items-start gap-2 rounded-lg border px-3 py-2.5 text-sm",
                feedback.tone === "warning"
                  ? "border-warning/30 bg-warning/10 text-warning"
                  : "border-success/30 bg-success/10 text-success",
              )}
            >
              {feedback.tone === "warning" ? (
                <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
              ) : (
                <CircleCheckIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
              )}
              <p className="min-w-0 break-words text-pretty">{feedback.message}</p>
            </div>
          ) : null}

          {barcodeInput.trim() ? (
            matchedProduct ? (
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-border bg-panel px-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-pretty text-foreground">
                    {matchedProduct.name}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    <span className="font-mono">{matchedProduct.barcode}</span> ·
                    Stock actual:{" "}
                    <span className="font-medium text-foreground tabular-nums">
                      {formatStockDisponible(
                        matchedProduct.stock,
                        matchedProduct.sale_unit,
                      )}
                    </span>{" "}
                    · Mínimo:{" "}
                    <span className="tabular-nums">
                      {formatQuantityShort(
                        matchedProduct.min_stock,
                        matchedProduct.sale_unit,
                      )}
                    </span>
                  </p>
                </div>
                <StockStatusBadge product={matchedProduct} />
              </div>
            ) : (
              <p className="rounded-lg border border-dashed border-line-strong px-3 py-2.5 text-sm text-muted-foreground">
                Sin coincidencia exacta para{" "}
                <span className="font-mono text-foreground">
                  {barcodeInput.trim()}
                </span>
                . Revisá el código o presioná Enter para verificarlo.
              </p>
            )
          ) : null}
        </div>
      </Card>

      <Card className="min-w-0 gap-0 overflow-hidden border border-border bg-card py-0 ring-0">
        <div className="flex flex-row items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-foreground">
              Movimientos de esta sesión
            </h2>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Últimos ajustes aplicados con el lector de códigos.
            </p>
          </div>
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand">
            <ScanBarcodeIcon className="size-4" aria-hidden />
          </span>
        </div>

        {movements.length === 0 ? (
          <Empty className="border-0 py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <ScanBarcodeIcon />
              </EmptyMedia>
              <EmptyTitle>Todavía no hay movimientos</EmptyTitle>
              <EmptyDescription>
                Escaneá el primer código de barras para sumar o restar stock.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ul className="divide-y divide-border">
            {movements.map((movement) => (
              <li
                key={movement.id}
                className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-lg",
                      movement.quantity > 0
                        ? "bg-success/10 text-success"
                        : "bg-danger/10 text-danger",
                    )}
                    aria-hidden
                  >
                    {movement.quantity > 0 ? (
                      <ArrowUpIcon className="size-4" />
                    ) : (
                      <ArrowDownIcon className="size-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-pretty text-foreground">
                      {movement.productName}
                    </p>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      <span className="font-mono text-xs">{movement.barcode}</span>{" "}
                      · Stock resultante:{" "}
                      <span className="font-medium text-foreground tabular-nums">
                        {formatStockDisponible(
                          movement.resultStock,
                          movement.unit,
                        )}
                      </span>{" "}
                      ·{" "}
                      {movement.time.toLocaleTimeString("es-AR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                    {movement.alertChange === "triggered" ? (
                      <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-warning">
                        <TriangleAlertIcon className="size-4" aria-hidden />
                        Alerta de stock bajo activada
                      </p>
                    ) : movement.alertChange === "cleared" ? (
                      <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-success">
                        <CircleCheckIcon className="size-4" aria-hidden />
                        Alerta de stock bajo despejada
                      </p>
                    ) : null}
                  </div>
                </div>
                <span
                  className={cn(
                    "shrink-0 text-sm font-semibold tabular-nums whitespace-nowrap",
                    movement.quantity > 0 ? "text-success" : "text-danger",
                  )}
                >
                  {formatSignedQuantity(movement.quantity, movement.unit)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
