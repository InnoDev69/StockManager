"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckIcon,
  CircleCheckIcon,
  PlusIcon,
  SearchIcon,
  SearchXIcon,
  ShoppingCartIcon,
  Trash2Icon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";
import { CartLineRow } from "@/components/pos/cart-line-row";
import { SalePaymentFields } from "@/components/sales/sale-payment-fields";
import { QtyInput } from "@/components/shared/qty-input";
import { StockStatusBadge } from "@/components/shared/status-badges";
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  createSale,
  getApiErrorMessage,
  getSale,
} from "@/lib/api";
import {
  formatCurrency,
  formatPricePerUnit,
  formatProductCount,
  formatQuantityShort,
  formatStockDisponible,
  getStockStatus,
  parseAmountInput,
  parseQuantityInput,
  quantityToInput,
  round2,
  round3,
} from "@/lib/format";
import { useProducts } from "@/lib/hooks";
import type { PaymentMethod, Product, Sale } from "@/lib/types";
import { cn } from "@/lib/utils";

interface CartItem {
  productId: number;
  quantity: number;
  draft: string;
  error: string | null;
}

interface CartLine {
  product: Product;
  quantity: number;
  draft: string;
  error: string | null;
}

interface PaymentErrors {
  customer?: string;
  amountPaid?: string;
}

export function PosView() {
  const {
    data: productsPage,
    isLoading: loadingProducts,
    error: productsError,
  } = useProducts({ limit: 250 });
  const products = useMemo(() => productsPage?.data ?? [], [productsPage]);

  const [search, setSearch] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [drafts, setDrafts] = useState<Record<number, string>>({});
  const [catalogErrors, setCatalogErrors] = useState<Record<number, string>>({});
  const [cart, setCart] = useState<CartItem[]>([]);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Efectivo");
  const [customerId, setCustomerId] = useState<number | null>(null);
  const [amountPaid, setAmountPaid] = useState("");
  const [paymentErrors, setPaymentErrors] = useState<PaymentErrors>({});
  const [lastSale, setLastSale] = useState<Sale | null>(null);

  const cartLines = useMemo<CartLine[]>(
    () =>
      cart
        .map((item) => {
          const product = products.find((p) => p.id === item.productId);
          return product
            ? {
                product,
                quantity: item.quantity,
                draft: item.draft,
                error: item.error,
              }
            : null;
        })
        .filter((item): item is CartLine => item !== null),
    [cart, products],
  );

  const total = round2(
    cartLines.reduce(
      (acc, line) => acc + line.quantity * line.product.price,
      0,
    ),
  );

  const availableProducts = useMemo(
    () =>
      products.filter((product) => !product.track_stock || product.stock > 0),
    [products],
  );

  const query = search.trim().toLowerCase();
  const filteredProducts = availableProducts.filter(
    (product) =>
      !query ||
      product.name.toLowerCase().includes(query) ||
      product.barcode.toLowerCase().includes(query) ||
      product.description.toLowerCase().includes(query),
  );

  const needsCustomer =
    paymentMethod === "Fiado" || paymentMethod === "Mixto";

  function getDraft(product: Product): string {
    return (
      drafts[product.id] ??
      (product.sale_unit === "kg" ? "0,500" : "1")
    );
  }

  function handleCatalogDraftChange(product: Product, value: string) {
    setDrafts((previous) => ({ ...previous, [product.id]: value }));
    setCatalogErrors((previous) => {
      if (!(product.id in previous)) return previous;
      const next = { ...previous };
      delete next[product.id];
      return next;
    });
  }

  function addToCart(product: Product, raw: string) {
    const parsed = parseQuantityInput(raw, product.sale_unit);
    if (!parsed.ok) {
      setCatalogErrors((previous) => ({
        ...previous,
        [product.id]: parsed.message,
      }));
      return;
    }

    const existingQty =
      cart.find((item) => item.productId === product.id)?.quantity ?? 0;
    const nextQty = round3(existingQty + parsed.value);

    if (product.track_stock && nextQty > product.stock + 0.0000001) {
      const message = `Stock insuficiente. Disponible: ${formatStockDisponible(product.stock, product.sale_unit)}`;
      setCatalogErrors((previous) => ({
        ...previous,
        [product.id]: message,
      }));
      toast.error(message);
      return;
    }

    setCatalogErrors((previous) => {
      if (!(product.id in previous)) return previous;
      const next = { ...previous };
      delete next[product.id];
      return next;
    });

    setCart((previous) => {
      const exists = previous.some((item) => item.productId === product.id);
      if (exists) {
        return previous.map((item) =>
          item.productId === product.id
            ? {
                ...item,
                quantity: nextQty,
                draft: quantityToInput(nextQty, product.sale_unit),
                error: null,
              }
            : item,
        );
      }
      return [
        ...previous,
        {
          productId: product.id,
          quantity: parsed.value,
          draft: quantityToInput(parsed.value, product.sale_unit),
          error: null,
        },
      ];
    });

    setDrafts((previous) => {
      if (!(product.id in previous)) return previous;
      const next = { ...previous };
      delete next[product.id];
      return next;
    });
    setSearch("");
    searchInputRef.current?.focus();
  }

  function normalizeCartItem(
    item: CartItem,
    product: Product,
  ): { item: CartItem; valid: boolean } {
    const parsed = parseQuantityInput(item.draft, product.sale_unit);
    if (!parsed.ok) {
      return { item: { ...item, error: parsed.message }, valid: false };
    }
    if (product.track_stock && parsed.value > product.stock + 0.0000001) {
      return {
        item: {
          ...item,
          error: `Stock insuficiente. Disponible: ${formatStockDisponible(product.stock, product.sale_unit)}`,
        },
        valid: false,
      };
    }
    return {
      item: {
        ...item,
        quantity: parsed.value,
        draft: quantityToInput(parsed.value, product.sale_unit),
        error: null,
      },
      valid: true,
    };
  }

  function handleDraftChange(productId: number, value: string) {
    setCart((previous) =>
      previous.map((item) =>
        item.productId === productId
          ? { ...item, draft: value, error: null }
          : item,
      ),
    );
  }

  function handleCommit(productId: number, raw: string) {
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    setCart((previous) =>
      previous.map((item) =>
        item.productId === productId
          ? normalizeCartItem({ ...item, draft: raw }, product).item
          : item,
      ),
    );
  }

  function handleRemove(productId: number) {
    setCart((previous) => previous.filter((item) => item.productId !== productId));
  }

  function clearCart() {
    setCart([]);
  }

  function openConfirmDialog() {
    if (cartLines.length === 0) return;
    let hasErrors = false;
    const normalized = cart.map((item) => {
      const product = products.find((p) => p.id === item.productId);
      if (!product) return item;
      const result = normalizeCartItem(item, product);
      if (!result.valid) hasErrors = true;
      return result.item;
    });
    setCart(normalized);
    if (hasErrors) return;
    setPaymentMethod("Efectivo");
    setCustomerId(null);
    setAmountPaid("");
    setPaymentErrors({});
    setSubmitError(null);
    setConfirmOpen(true);
  }

  function handleMethodChange(next: PaymentMethod) {
    setPaymentMethod(next);
    setPaymentErrors({});
    setSubmitError(null);
  }

  async function processSale() {
    if (cartLines.length === 0 || processing) return;
    const errors: PaymentErrors = {};

    if (needsCustomer && customerId == null) {
      errors.customer = "Seleccioná un cliente para continuar.";
    }

    let amountPaidValue: number | null = null;
    if (paymentMethod === "Mixto") {
      const parsed = parseAmountInput(amountPaid, "El monto abonado");
      if (!parsed.ok) {
        errors.amountPaid = parsed.message;
      } else if (parsed.value <= 0) {
        errors.amountPaid = "El monto abonado debe ser mayor a 0";
      } else if (parsed.value >= total) {
        errors.amountPaid = `En una venta mixta, el monto abonado debe ser menor al total (${formatCurrency(total)}).`;
      } else {
        amountPaidValue = parsed.value;
      }
    }

    setPaymentErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setProcessing(true);
    setSubmitError(null);
    try {
      const result = await createSale({
        items: cartLines.map((line) => ({
          item_id: line.product.id,
          quantity: line.quantity,
        })),
        payment_method: paymentMethod,
        customer_id: needsCustomer ? customerId : null,
        amount_paid: paymentMethod === "Mixto" ? amountPaidValue : null,
      });
      const sale = result.sale ?? (await getSale(result.sale_id));
      setLastSale(sale);
      setCart([]);
      setDrafts({});
      setCatalogErrors({});
      setConfirmOpen(false);
      setPaymentMethod("Efectivo");
      setCustomerId(null);
      setAmountPaid("");
      setPaymentErrors({});
      toast.success(`Venta #${sale.id} registrada correctamente`);
    } catch (error) {
      const message = getApiErrorMessage(error);
      setSubmitError(message);
      toast.error(message);
    } finally {
      setProcessing(false);
    }
  }

  const hasInvalidLines = cart.some((item) => item.error !== null);

  return (
    <div className="flex min-w-0 flex-col gap-5">
      {lastSale ? (
        <Alert className="border-success/30 bg-success/10 text-success">
          <CircleCheckIcon />
          <AlertTitle>Venta #{lastSale.id} registrada</AlertTitle>
          <AlertDescription className="text-muted-foreground">
            Total cobrado:{" "}
            <span className="font-medium text-foreground tabular-nums">
              {formatCurrency(lastSale.total)}
            </span>{" "}
            · Pago: {lastSale.payment_method}
            {lastSale.pending > 0 ? (
              <>
                {" "}
                · Queda fiado:{" "}
                <span className="font-medium text-foreground tabular-nums">
                  {formatCurrency(lastSale.pending)}
                </span>
              </>
            ) : null}
            .{" "}
            <Link
              href="/sales"
              className="font-medium text-brand underline-offset-4 hover:underline"
            >
              Ver historial de ventas
            </Link>
          </AlertDescription>
          <AlertAction>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground hover:text-foreground"
              onClick={() => setLastSale(null)}
              aria-label="Cerrar confirmación de venta"
            >
              <XIcon />
            </Button>
          </AlertAction>
        </Alert>
      ) : null}

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <section aria-label="Catálogo de productos" className="flex min-w-0 flex-col gap-3">
          <div className="relative min-w-0">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              ref={searchInputRef}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (
                  event.key === "Enter" &&
                  !event.nativeEvent.isComposing &&
                  event.keyCode !== 229 &&
                  filteredProducts.length === 1
                ) {
                  event.preventDefault();
                  const only = filteredProducts[0];
                  addToCart(only, getDraft(only));
                }
              }}
              placeholder="Buscar producto por nombre o código de barras…"
              aria-label="Buscar producto"
              autoComplete="off"
              className="h-11 border-line-strong bg-glass pr-10 pl-10 text-base md:text-sm"
            />
            {search ? (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  searchInputRef.current?.focus();
                }}
                className="absolute top-1/2 right-2 flex size-7 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-hover hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Limpiar búsqueda"
              >
                <XIcon className="size-4" aria-hidden />
              </button>
            ) : null}
          </div>

          {productsError ? (
            <Alert variant="destructive" className="border-danger/30 bg-danger/10">
              <TriangleAlertIcon />
              <AlertTitle>No se pudo cargar el catálogo</AlertTitle>
              <AlertDescription>{getApiErrorMessage(productsError)}</AlertDescription>
            </Alert>
          ) : null}

          <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
            <CardHeader className="flex-row items-center justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
              <div className="min-w-0">
                <CardTitle className="text-base font-semibold text-foreground">
                  Productos
                </CardTitle>
                <CardDescription className="mt-0.5 text-sm text-muted-foreground">
                  {loadingProducts
                    ? "Cargando catálogo…"
                    : query
                      ? `${formatProductCount(filteredProducts.length)} ${filteredProducts.length === 1 ? "encontrado" : "encontrados"}.`
                      : `${formatProductCount(availableProducts.length)} disponibles para vender.`}
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              {loadingProducts ? (
                <div className="flex flex-col gap-3 p-4 sm:p-5">
                  {[0, 1, 2, 3].map((index) => (
                    <div key={index} className="flex items-center justify-between gap-4">
                      <div className="flex min-w-0 flex-1 flex-col gap-2">
                        <Skeleton className="h-4 w-48" />
                        <Skeleton className="h-3 w-64" />
                      </div>
                      <Skeleton className="h-9 w-40" />
                    </div>
                  ))}
                </div>
              ) : filteredProducts.length === 0 ? (
                <Empty className="border-0 py-8">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <SearchXIcon />
                    </EmptyMedia>
                    <EmptyTitle>
                      {query
                        ? "No se encontraron productos"
                        : "No hay productos disponibles"}
                    </EmptyTitle>
                    <EmptyDescription>
                      {query
                        ? "Probá con otro nombre o código de barras. Solo se muestran productos con stock disponible."
                        : "Todos los productos están sin stock. Reponé existencias desde Inventario para poder vender."}
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <ul className="divide-y divide-border">
                  {filteredProducts.map((product) => {
                    const error = catalogErrors[product.id];
                    const isLow = getStockStatus(product) === "low";
                    return (
                      <li
                        key={product.id}
                        className="flex min-w-0 flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-pretty text-foreground">
                            {product.name}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                            <span className="font-mono text-xs">
                              {product.barcode}
                            </span>
                            <span aria-hidden>·</span>
                            <span className="font-medium text-foreground tabular-nums">
                              {formatPricePerUnit(product.price, product.sale_unit)}
                            </span>
                            <span aria-hidden>·</span>
                            <span
                              className={cn(
                                "tabular-nums",
                                isLow && "text-warning",
                              )}
                            >
                              {formatStockDisponible(product.stock, product.sale_unit)}
                            </span>
                            {isLow ? <StockStatusBadge product={product} /> : null}
                          </div>
                          {error ? (
                            <p
                              role="alert"
                              className="mt-1 text-sm text-pretty text-destructive"
                            >
                              {error}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <QtyInput
                            value={getDraft(product)}
                            onChange={(value) =>
                              handleCatalogDraftChange(product, value)
                            }
                            onCommit={(value) => addToCart(product, value)}
                            unit={product.sale_unit}
                            ariaLabel={`Cantidad de ${product.name}`}
                            placeholder={
                              product.sale_unit === "kg" ? "0,500" : "1"
                            }
                            invalid={Boolean(error)}
                            className="w-28"
                          />
                          <Button
                            type="button"
                            className="h-9 gap-1.5 px-3"
                            onClick={() => addToCart(product, getDraft(product))}
                            aria-label={`Agregar ${product.name} al carrito`}
                          >
                            <PlusIcon data-icon="inline-start" />
                            Agregar
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </section>

        <aside className="min-w-0 lg:sticky lg:top-20 lg:self-start">
          <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
            <CardHeader className="flex-row items-center justify-between gap-3 border-b border-border px-4 py-3.5">
              <div className="min-w-0">
                <CardTitle className="text-base font-semibold text-foreground">
                  Carrito
                </CardTitle>
                <CardDescription className="mt-0.5 text-sm text-muted-foreground">
                  {formatProductCount(cartLines.length)}
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="gap-1.5 text-muted-foreground hover:text-danger"
                onClick={clearCart}
                disabled={cartLines.length === 0}
              >
                <Trash2Icon data-icon="inline-start" />
                Vaciar
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {cartLines.length === 0 ? (
                <Empty className="border-0 py-8">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <ShoppingCartIcon />
                    </EmptyMedia>
                    <EmptyTitle>El carrito está vacío</EmptyTitle>
                    <EmptyDescription>
                      Buscá un producto y agregalo para comenzar la venta.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="flex flex-col divide-y divide-border px-4 sm:px-5">
                  {cartLines.map((line) => (
                    <CartLineRow
                      key={line.product.id}
                      product={line.product}
                      quantity={line.quantity}
                      draft={line.draft}
                      error={line.error}
                      onDraftChange={handleDraftChange}
                      onCommit={handleCommit}
                      onRemove={handleRemove}
                    />
                  ))}
                </div>
              )}
            </CardContent>
            <CardFooter className="flex w-full flex-col gap-3 border-t border-border bg-panel/40 px-4 py-4">
              <div className="flex w-full items-center justify-between gap-3">
                <span className="text-sm text-muted-foreground">Total</span>
                <span className="text-[clamp(1.4rem,2.4vw,1.9rem)] leading-none font-semibold tracking-tight text-foreground tabular-nums">
                  {formatCurrency(total)}
                </span>
              </div>
              <Button
                type="button"
                size="lg"
                className="h-11 w-full gap-2 text-sm"
                disabled={cartLines.length === 0 || hasInvalidLines || processing}
                onClick={openConfirmDialog}
              >
                <CheckIcon data-icon="inline-start" />
                Confirmar Venta
              </Button>
              {hasInvalidLines ? (
                <p className="text-center text-sm text-destructive">
                  Corregí las cantidades marcadas para continuar.
                </p>
              ) : null}
            </CardFooter>
          </Card>
        </aside>
      </div>

      <Dialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (processing) return;
          setConfirmOpen(open);
        }}
      >
        <DialogContent
          showCloseButton={false}
          className="flex max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden border border-line-strong bg-card p-0 text-card-foreground sm:max-w-lg"
        >
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            className="absolute top-3 right-3 text-muted-foreground hover:text-foreground"
            onClick={() => setConfirmOpen(false)}
            disabled={processing}
            aria-label="Cerrar confirmación de venta"
          >
            <XIcon />
          </Button>
          <DialogHeader className="shrink-0 border-b border-border px-4 py-3.5 pr-12 sm:px-5">
            <DialogTitle className="text-base font-semibold text-foreground">
              Confirmar Venta
            </DialogTitle>
            <DialogDescription className="text-sm text-muted-foreground">
              Revisá el detalle y elegí el método de pago.
            </DialogDescription>
          </DialogHeader>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
            <div className="flex min-w-0 flex-col gap-4">
              {submitError ? (
                <Alert
                  variant="destructive"
                  className="border-danger/30 bg-danger/10"
                >
                  <TriangleAlertIcon />
                  <AlertTitle>No se pudo registrar la venta</AlertTitle>
                  <AlertDescription>{submitError}</AlertDescription>
                </Alert>
              ) : null}

              <div className="min-w-0 rounded-lg border border-border bg-panel/60 p-3.5">
                <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-muted-foreground">
                    Total a cobrar
                  </p>
                  <p className="text-[clamp(1.5rem,2.6vw,2rem)] leading-none font-semibold tracking-tight text-foreground tabular-nums">
                    {formatCurrency(total)}
                  </p>
                </div>
                <ul className="mt-3 flex flex-col gap-2 border-t border-border pt-3">
                  {cartLines.map(({ product, quantity }) => (
                    <li
                      key={product.id}
                      className="flex min-w-0 items-start justify-between gap-3 text-sm"
                    >
                      <span className="min-w-0 text-pretty text-muted-foreground">
                        <span className="font-medium text-foreground">
                          {product.name}
                        </span>{" "}
                        ·{" "}
                        <span className="tabular-nums">
                          {formatQuantityShort(quantity, product.sale_unit)}
                        </span>
                      </span>
                      <span className="shrink-0 font-medium text-foreground tabular-nums">
                        {formatCurrency(round2(quantity * product.price))}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <SalePaymentFields
                method={paymentMethod}
                onMethodChange={handleMethodChange}
                total={total}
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
            </div>
          </div>

          <DialogFooter className="sticky bottom-0 z-10 mx-0 mb-0 shrink-0 flex-col-reverse gap-2 rounded-b-xl border-t border-border bg-card px-4 py-3 sm:flex-row sm:justify-end sm:px-5">
            <Button
              type="button"
              variant="outline"
              size="lg"
              className="h-10 border-line-strong bg-glass sm:min-w-28"
              onClick={() => setConfirmOpen(false)}
              disabled={processing}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="lg"
              className="h-10 gap-2 sm:min-w-40"
              onClick={processSale}
              disabled={processing || cartLines.length === 0}
            >
              <CheckIcon data-icon="inline-start" />
              {processing ? "Procesando…" : "Procesar Venta"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
