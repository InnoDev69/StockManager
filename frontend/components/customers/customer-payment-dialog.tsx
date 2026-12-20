"use client";

import { useState } from "react";
import { TriangleAlertIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  getApiErrorMessage,
  registerCustomerPayment,
} from "@/lib/api";
import { formatCurrency, parseAmountInput, round2 } from "@/lib/format";
import type { Customer } from "@/lib/types";

interface CustomerPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer: Customer | null;
  onPaid?: () => void;
}

interface CustomerPaymentContentProps {
  customer: Customer;
  onOpenChange: (open: boolean) => void;
  onPaid?: () => void;
}

function amountToInput(value: number): string {
  return String(round2(value)).replace(".", ",");
}

function CustomerPaymentContent({
  customer,
  onOpenChange,
  onPaid,
}: CustomerPaymentContentProps) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (paying) return;

    const parsed = parseAmountInput(amount, "El monto");
    if (!parsed.ok) {
      setError(parsed.message);
      return;
    }
    if (parsed.value <= 0) {
      setError("El monto debe ser mayor a 0.");
      return;
    }
    if (parsed.value > customer.balance + 0.001) {
      setError(
        `El monto no puede superar la deuda pendiente (${formatCurrency(customer.balance)}).`,
      );
      return;
    }

    setPaying(true);
    setError(null);
    setFormError(null);
    try {
      await registerCustomerPayment(
        customer.id,
        parsed.value,
        note.trim() || undefined,
      );
      toast.success(
        parsed.value >= customer.balance - 0.001
          ? "Deuda saldada correctamente"
          : "Pago parcial registrado correctamente",
      );
      onOpenChange(false);
      onPaid?.();
    } catch (caught) {
      const message = getApiErrorMessage(caught);
      setFormError(message);
      toast.error(message);
    } finally {
      setPaying(false);
    }
  }

  const quickAmounts = [
    { label: "Mitad", value: round2(customer.balance / 2) },
    { label: "Saldo total", value: customer.balance },
  ].filter((option) => option.value > 0);

  return (
    <DialogContent
      showCloseButton={false}
      className="flex max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden border border-line-strong bg-card p-0 text-card-foreground sm:max-w-md"
    >
      <DialogHeader className="relative shrink-0 border-b border-border px-4 py-3.5 pr-12 sm:px-5 sm:pr-14">
        <DialogTitle className="text-base font-semibold text-foreground">
          Registrar pago
        </DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground">
          {customer.name} · Saldo pendiente: {formatCurrency(customer.balance)}
        </DialogDescription>
        <DialogClose
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute top-3 right-3 text-muted-foreground hover:text-foreground"
              aria-label="Cerrar"
              disabled={paying}
            />
          }
        >
          <XIcon />
        </DialogClose>
      </DialogHeader>
      <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          <div className="flex flex-col gap-4">
            {formError ? (
              <Alert variant="destructive" className="border-danger/30 bg-danger/10">
                <TriangleAlertIcon />
                <AlertTitle>No se pudo registrar el pago</AlertTitle>
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            ) : null}
            <Field data-invalid={error ? true : undefined}>
              <FieldLabel htmlFor="payment-amount">
                Monto a abonar{" "}
                <span className="text-danger" aria-hidden>
                  *
                </span>
              </FieldLabel>
              <div className="relative">
                <span
                  className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground"
                  aria-hidden
                >
                  $
                </span>
                <Input
                  id="payment-amount"
                  value={amount}
                  onChange={(event) => {
                    setAmount(event.target.value);
                    setError(null);
                  }}
                  inputMode="decimal"
                  placeholder="0,00"
                  autoComplete="off"
                  aria-invalid={error ? true : undefined}
                  className="h-9 border-line-strong bg-glass pl-7 tabular-nums"
                />
              </div>
              {error ? (
                <FieldError>{error}</FieldError>
              ) : (
                <FieldDescription>
                  Podés usar coma o punto. El monto no puede superar la deuda
                  pendiente.
                </FieldDescription>
              )}
              {quickAmounts.length > 0 ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {quickAmounts.map((option) => (
                    <Button
                      key={option.label}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 border-line-strong bg-glass"
                      onClick={() => {
                        setAmount(amountToInput(option.value));
                        setError(null);
                      }}
                      disabled={paying}
                    >
                      {option.label} · {formatCurrency(option.value)}
                    </Button>
                  ))}
                </div>
              ) : null}
            </Field>
            <Field>
              <FieldLabel htmlFor="payment-note">
                Nota{" "}
                <span className="font-normal text-muted-foreground">
                  (opcional)
                </span>
              </FieldLabel>
              <Input
                id="payment-note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={120}
                placeholder="Ej.: Efectivo recibido en mostrador"
                autoComplete="off"
                className="h-9 border-line-strong bg-glass"
              />
            </Field>
          </div>
        </div>
        <DialogFooter className="mx-0 mb-0 shrink-0 gap-2 rounded-b-xl border-t border-border bg-card px-4 py-3 sm:justify-end sm:px-5">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-10 border-line-strong bg-glass sm:min-w-28"
            onClick={() => onOpenChange(false)}
            disabled={paying}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            size="lg"
            className="h-10 sm:min-w-36"
            disabled={paying}
          >
            {paying ? "Registrando…" : "Registrar pago"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

export function CustomerPaymentDialog({
  open,
  onOpenChange,
  customer,
  onPaid,
}: CustomerPaymentDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && customer ? (
        <CustomerPaymentContent
          customer={customer}
          onOpenChange={onOpenChange}
          onPaid={onPaid}
        />
      ) : null}
    </Dialog>
  );
}
