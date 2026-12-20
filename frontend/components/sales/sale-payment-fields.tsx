"use client";

import {
  ArrowLeftRightIcon,
  BanknoteIcon,
  HandCoinsIcon,
  SplitIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { CustomerPicker } from "@/components/sales/customer-picker";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import {
  formatCurrency,
  parseAmountInput,
  round2,
} from "@/lib/format";
import { useCustomers } from "@/lib/hooks";
import type { PaymentMethod } from "@/lib/types";

const PAYMENT_METHODS: Array<{
  value: PaymentMethod;
  label: string;
  icon: typeof BanknoteIcon;
}> = [
  { value: "Efectivo", label: "Efectivo", icon: BanknoteIcon },
  { value: "Transferencia", label: "Transferencia", icon: ArrowLeftRightIcon },
  { value: "Fiado", label: "Fiado", icon: HandCoinsIcon },
  { value: "Mixto", label: "Mixto", icon: SplitIcon },
];

interface SalePaymentFieldsProps {
  method: PaymentMethod;
  onMethodChange: (method: PaymentMethod) => void;
  total: number;
  customerId: number | null;
  onCustomerIdChange: (customerId: number | null) => void;
  amountPaid: string;
  onAmountPaidChange: (value: string) => void;
  customerError?: string;
  amountPaidError?: string;
}

export function SalePaymentFields({
  method,
  onMethodChange,
  total,
  customerId,
  onCustomerIdChange,
  amountPaid,
  onAmountPaidChange,
  customerError,
  amountPaidError,
}: SalePaymentFieldsProps) {
  const { data: customersData } = useCustomers();
  const customers = customersData?.data ?? [];

  const needsCustomer = method === "Fiado" || method === "Mixto";
  const selectedCustomer =
    customers.find((customer) => customer.id === customerId) ?? null;

  const amountParsed = parseAmountInput(amountPaid, "El monto abonado");
  const pendingPreview =
    method === "Fiado"
      ? round2(total)
      : method === "Mixto" && amountParsed.ok
        ? round2(Math.max(0, total - amountParsed.value))
        : null;

  const exceedsLimit =
    selectedCustomer != null &&
    pendingPreview != null &&
    pendingPreview > 0 &&
    selectedCustomer.credit_limit != null &&
    selectedCustomer.balance + pendingPreview >
      selectedCustomer.credit_limit + 0.001;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium text-foreground">Método de pago</p>
        <ToggleGroup
          value={[method]}
          onValueChange={(values) => {
            const next = values[0] as PaymentMethod | undefined;
            if (next) onMethodChange(next);
          }}
          aria-label="Método de pago"
          className="grid w-full grid-cols-2 gap-2"
        >
          {PAYMENT_METHODS.map((option) => {
            const Icon = option.icon;
            return (
              <ToggleGroupItem
                key={option.value}
                value={option.value}
                variant="outline"
                className="h-10 w-full justify-start gap-2 border-line-strong bg-glass px-3 text-sm aria-pressed:border-primary aria-pressed:bg-primary/15 aria-pressed:text-foreground"
              >
                <Icon aria-hidden />
                {option.label}
              </ToggleGroupItem>
            );
          })}
        </ToggleGroup>
      </div>

      {needsCustomer ? (
        <div className="flex min-w-0 flex-col gap-2">
          <p className="text-sm font-medium text-foreground">
            Cliente{" "}
            <span className="text-danger" aria-hidden>
              *
            </span>
            <span className="sr-only">(obligatorio)</span>
          </p>
          <CustomerPicker
            customers={customers}
            value={customerId}
            onChange={onCustomerIdChange}
            invalid={Boolean(customerError)}
          />
          {customerError ? (
            <p role="alert" className="text-sm text-destructive">
              {customerError}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              {method === "Fiado"
                ? "La venta completa queda como deuda del cliente."
                : "El monto no abonado queda como deuda del cliente."}
            </p>
          )}
          {selectedCustomer ? (
            <div className="rounded-lg border border-border bg-glass px-3 py-2 text-sm text-muted-foreground">
              <span className="font-medium text-foreground">
                {selectedCustomer.name}
              </span>{" "}
              · Deuda actual:{" "}
              <span className="text-foreground tabular-nums">
                {formatCurrency(selectedCustomer.balance)}
              </span>{" "}
              · Límite:{" "}
              {selectedCustomer.credit_limit == null ? (
                "Sin límite"
              ) : (
                <span className="text-foreground tabular-nums">
                  {formatCurrency(selectedCustomer.credit_limit)}
                </span>
              )}
            </div>
          ) : null}
          {exceedsLimit &&
          selectedCustomer &&
          selectedCustomer.credit_limit != null &&
          pendingPreview != null ? (
            <Alert className="border-warning/30 bg-warning/10 text-warning">
              <TriangleAlertIcon />
              <AlertTitle>Supera el límite de crédito</AlertTitle>
              <AlertDescription className="text-muted-foreground">
                La deuda quedaría en{" "}
                <span className="font-medium text-foreground tabular-nums">
                  {formatCurrency(selectedCustomer.balance + pendingPreview)}
                </span>{" "}
                y el límite es{" "}
                <span className="font-medium text-foreground tabular-nums">
                  {formatCurrency(selectedCustomer.credit_limit)}
                </span>
                .
              </AlertDescription>
            </Alert>
          ) : null}
        </div>
      ) : null}

      {method === "Mixto" ? (
        <div className="flex flex-col gap-2">
          <Label htmlFor="sale-amount-paid" className="text-sm font-medium">
            Monto abonado ahora{" "}
            <span className="text-danger" aria-hidden>
              *
            </span>
          </Label>
          <div className="relative">
            <span
              className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground"
              aria-hidden
            >
              $
            </span>
            <Input
              id="sale-amount-paid"
              value={amountPaid}
              onChange={(event) => onAmountPaidChange(event.target.value)}
              inputMode="decimal"
              placeholder="0,00"
              autoComplete="off"
              aria-invalid={amountPaidError ? true : undefined}
              className="h-9 border-line-strong bg-glass pl-7 tabular-nums"
            />
          </div>
          {amountPaidError ? (
            <p role="alert" className="text-sm text-destructive">
              {amountPaidError}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              El resto queda como deuda del cliente. Podés usar coma o punto.
            </p>
          )}
        </div>
      ) : null}

      {method === "Fiado" ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-warning/25 bg-warning/10 px-3 py-2.5">
          <span className="text-sm text-muted-foreground">Queda fiado</span>
          <span className="text-sm font-semibold text-warning tabular-nums">
            {formatCurrency(total)}
          </span>
        </div>
      ) : null}

      {method === "Mixto" && pendingPreview != null ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-warning/25 bg-warning/10 px-3 py-2.5">
          <span className="text-sm text-muted-foreground">Queda fiado</span>
          <span className="text-sm font-semibold text-warning tabular-nums">
            {formatCurrency(pendingPreview)}
          </span>
        </div>
      ) : null}
    </div>
  );
}
