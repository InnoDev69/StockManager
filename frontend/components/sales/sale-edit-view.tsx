"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckIcon, ReceiptTextIcon, TriangleAlertIcon } from "lucide-react";
import { toast } from "sonner";
import { SaleEditLine } from "@/components/sales/sale-edit-line";
import { SalePaymentFields } from "@/components/sales/sale-payment-fields";
import { PaymentMethodBadge } from "@/components/shared/status-badges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { getApiErrorMessage, updateSale } from "@/lib/api";
import {
  formatCurrency,
  formatDate,
  formatQuantityShort,
  parseAmountInput,
  parseQuantityInput,
  quantityToInput,
  round2,
  round3,
} from "@/lib/format";
import { useProducts, useSale } from "@/lib/hooks";
import type {
  PaymentMethod,
  Product,
  Sale,
  SaleUnit,
} from "@/lib/types";
import { cn } from "@/lib/utils";

interface EditLine {
  itemId: number;
  name: string;
  unit: SaleUnit;
  price: number;
  originalQuantity: number;
  quantity: number;
  draft: string;
  error: string | null;
}

interface PaymentErrors {
  customer?: string;
  amountPaid?: string;
}

export function SaleEditView({ saleId }: { saleId: number }) {
  const {
    data: sale,
    isLoading: loadingSale,
    error: saleError,
  } = useSale(saleId);
  const {
    data: productsPage,
    isLoading: loadingProducts,
    error: productsError,
  } = useProducts({ limit: 250 });

  if (loadingSale || (sale && loadingProducts && !productsPage)) {
    return (
      <div className="flex min-w-0 flex-col gap-4">
        <Skeleton className="h-24 w-full" />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    );
  }

  if (!sale || saleError) {
    return (
      <div className="rounded-xl border border-border bg-card p-4">
        <Empty className="border border-dashed border-line-strong py-10">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <ReceiptTextIcon />
            </EmptyMedia>
            <EmptyTitle>Venta no encontrada</EmptyTitle>
            <EmptyDescription>
              {saleError
                ? getApiErrorMessage(saleError)
                : "La venta que querés editar no existe o fue eliminada."}
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link href="/sales" className={buttonVariants({ size: "lg" })}>
              Volver a ventas
            </Link>
          </EmptyContent>
        </Empty>
      </div>
    );
  }

  if (productsError && !productsPage) {
    return (
      <Alert variant="destructive" className="border-danger/30 bg-danger/10">
        <TriangleAlertIcon />
        <AlertTitle>No se pudieron cargar los productos</AlertTitle>
        <AlertDescription>{getApiErrorMessage(productsError)}</AlertDescription>
      </Alert>
    );
  }

  if (!productsPage) {
    return (
      <div className="flex min-w-0 flex-col gap-4">
        <Skeleton className="h-24 w-full" />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    );
  }

  return (
    <SaleEditForm key={sale.id} sale={sale} products={productsPage.data} />
  );
}

function SaleEditForm({
  sale,
  products,
}: {
  sale: Sale;
  products: Product[];
}) {
  const router = useRouter();

  const [lines, setLines] = useState<EditLine[]>(() =>
    sale.products.map((item) => ({
      itemId: item.item_id,
      name: item.name,
      unit: item.sale_unit,
      price: item.price,
      originalQuantity: item.quantity,
      quantity: item.quantity,
      draft: quantityToInput(item.quantity, item.sale_unit),
      error: null,
    })),
  );
  const [method, setMethod] = useState<PaymentMethod>(sale.payment_method);
  const [customerId, setCustomerId] = useState<number | null>(sale.customer_id);
  const [amountPaid, setAmountPaid] = useState(() =>
    sale.payment_method === "Mixto" && sale.amount_paid != null
      ? String(sale.amount_paid).replace(".", ",")
      : "",
  );
  const [paymentErrors, setPaymentErrors] = useState<PaymentErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const productById = new Map(products.map((product) => [product.id, product]));
  const currentStockFor = (itemId: number) =>
    productById.get(itemId)?.stock ?? 0;

  const newTotal = round2(
    lines.reduce((acc, line) => acc + line.quantity * line.price, 0),
  );
  const needsCustomer = method === "Fiado" || method === "Mixto";
  const hasInvalidLines = lines.some((line) => line.error !== null);

  function normalizeLine(line: EditLine): { line: EditLine; valid: boolean } {
    const available = round3(currentStockFor(line.itemId) + line.originalQuantity);
    const parsed = parseQuantityInput(line.draft, line.unit);
    if (!parsed.ok) {
      return { line: { ...line, error: parsed.message }, valid: false };
    }
    if (parsed.value > available + 0.0000001) {
      return {
        line: {
          ...line,
          error: `Stock insuficiente. Disponible al editar: ${formatQuantityShort(available, line.unit)}`,
        },
        valid: false,
      };
    }
    return {
      line: {
        ...line,
        quantity: parsed.value,
        draft: quantityToInput(parsed.value, line.unit),
        error: null,
      },
      valid: true,
    };
  }

  function handleDraftChange(itemId: number, value: string) {
    setLines((previous) =>
      previous.map((line) =>
        line.itemId === itemId
          ? { ...line, draft: value, error: null }
          : line,
      ),
    );
    setSubmitError(null);
  }

  function handleCommit(itemId: number, raw: string) {
    setLines((previous) =>
      previous.map((line) =>
        line.itemId === itemId
          ? normalizeLine({ ...line, draft: raw }).line
          : line,
      ),
    );
  }

  function handleMethodChange(next: PaymentMethod) {
    setMethod(next);
    setPaymentErrors({});
    setSubmitError(null);
  }

  async function handleSave() {
    if (submitting) return;

    let anyLineError = false;
    const normalizedLines = lines.map((line) => {
      const result = normalizeLine(line);
      if (!result.valid) anyLineError = true;
      return result.line;
    });
    setLines(normalizedLines);
    if (anyLineError || normalizedLines.length === 0) {
      setSubmitError("Revisá las cantidades marcadas antes de guardar.");
      return;
    }

    const normalizedTotal = round2(
      normalizedLines.reduce(
        (acc, line) => acc + line.quantity * line.price,
        0,
      ),
    );

    const errors: PaymentErrors = {};
    if (needsCustomer && customerId == null) {
      errors.customer = "Seleccioná un cliente para continuar.";
    }

    let amountPaidValue: number | null = null;
    if (method === "Mixto") {
      const parsed = parseAmountInput(amountPaid, "El monto abonado");
      if (!parsed.ok) {
        errors.amountPaid = parsed.message;
      } else if (parsed.value <= 0) {
        errors.amountPaid = "El monto abonado debe ser mayor a 0";
      } else if (parsed.value >= normalizedTotal) {
        errors.amountPaid = `En una venta mixta, el monto abonado debe ser menor al total (${formatCurrency(normalizedTotal)}).`;
      } else {
        amountPaidValue = parsed.value;
      }
    }

    setPaymentErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    setSubmitError(null);
    try {
      await updateSale(sale.id, {
        items: normalizedLines.map((line) => ({
          item_id: line.itemId,
          quantity: line.quantity,
          price: line.price,
        })),
        payment_method: method,
        customer_id: needsCustomer ? customerId : null,
        amount_paid: method === "Mixto" ? amountPaidValue : null,
      });
      toast.success("Venta actualizada correctamente");
      router.push("/sales");
    } catch (error) {
      const message = getApiErrorMessage(error);
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
        <CardContent className="grid min-w-0 gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-4">
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">Fecha de la venta</p>
            <p className="mt-1 text-sm font-medium text-foreground tabular-nums">
              {formatDate(sale.date, true)}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">Vendedor</p>
            <p className="mt-1 text-sm font-medium text-foreground">
              {sale.vendedor}
            </p>
          </div>
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">Pago original</p>
            <div className="mt-1">
              <PaymentMethodBadge method={sale.payment_method} />
            </div>
          </div>
          <div className="min-w-0">
            <p className="text-sm text-muted-foreground">Total original</p>
            <p className="mt-1 text-sm font-medium text-foreground tabular-nums">
              {formatCurrency(sale.total)}
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
          <CardHeader className="border-b border-border px-4 py-3.5 sm:px-5">
            <CardTitle className="text-base font-semibold text-foreground">
              Productos de la venta
            </CardTitle>
            <CardDescription className="text-sm text-pretty text-muted-foreground">
              Modificá las cantidades. Al guardar se restauran las cantidades
              originales al stock y se descuentan las nuevas.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="flex flex-col divide-y divide-border px-4 sm:px-5">
              {lines.map((line) => (
                <SaleEditLine
                  key={line.itemId}
                  itemId={line.itemId}
                  name={line.name}
                  unit={line.unit}
                  price={line.price}
                  originalQuantity={line.originalQuantity}
                  quantity={line.quantity}
                  draft={line.draft}
                  error={line.error}
                  currentStock={currentStockFor(line.itemId)}
                  onDraftChange={handleDraftChange}
                  onCommit={handleCommit}
                />
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0 lg:sticky lg:top-20 lg:self-start">
          <CardHeader className="border-b border-border px-4 py-3.5 sm:px-5">
            <CardTitle className="text-base font-semibold text-foreground">
              Resumen y pago
            </CardTitle>
            <CardDescription className="text-sm text-muted-foreground">
              Total recalculado con las cantidades nuevas.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex min-w-0 flex-col gap-4 p-4 sm:p-5">
            {submitError ? (
              <Alert
                variant="destructive"
                className="border-danger/30 bg-danger/10"
              >
                <TriangleAlertIcon />
                <AlertTitle>No se pudo actualizar la venta</AlertTitle>
                <AlertDescription>{submitError}</AlertDescription>
              </Alert>
            ) : null}

            <SalePaymentFields
              method={method}
              onMethodChange={handleMethodChange}
              total={newTotal}
              customerId={customerId}
              onCustomerIdChange={(id) => {
                setCustomerId(id);
                setPaymentErrors((previous) => ({
                  ...previous,
                  customer: undefined,
                }));
              }}
              amountPaid={amountPaid}
              onAmountPaidChange={(value) => {
                setAmountPaid(value);
                setPaymentErrors((previous) => ({
                  ...previous,
                  amountPaid: undefined,
                }));
              }}
              customerError={paymentErrors.customer}
              amountPaidError={paymentErrors.amountPaid}
            />
          </CardContent>
          <CardFooter className="flex w-full flex-col gap-3 border-t border-border bg-panel/40 px-4 py-4">
            <div className="flex w-full items-center justify-between gap-3">
              <span className="text-sm text-muted-foreground">Nuevo total</span>
              <span className="text-[clamp(1.4rem,2.4vw,1.9rem)] leading-none font-semibold tracking-tight text-foreground tabular-nums">
                {formatCurrency(newTotal)}
              </span>
            </div>
            {newTotal !== sale.total ? (
              <p className="text-sm text-muted-foreground">
                Total anterior:{" "}
                <span className="tabular-nums">{formatCurrency(sale.total)}</span>
              </p>
            ) : null}
            {hasInvalidLines ? (
              <p className="text-sm text-destructive">
                Corregí las cantidades marcadas para continuar.
              </p>
            ) : null}
            <div className="flex w-full flex-col-reverse gap-2 sm:flex-row">
              <Link
                href="/sales"
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "h-10 flex-1 justify-center border-line-strong bg-glass",
                )}
              >
                Cancelar
              </Link>
              <Button
                type="button"
                size="lg"
                className="h-10 flex-1 gap-2"
                onClick={handleSave}
                disabled={submitting || hasInvalidLines || lines.length === 0}
              >
                <CheckIcon data-icon="inline-start" />
                {submitting ? "Guardando…" : "Guardar cambios"}
              </Button>
            </div>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
