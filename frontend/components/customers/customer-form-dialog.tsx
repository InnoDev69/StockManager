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
  createCustomer,
  getApiErrorMessage,
  updateCustomer,
} from "@/lib/api";
import { parsePriceInput } from "@/lib/format";
import {
  PHONE_MAX_LENGTH,
  sanitizePhoneInput,
  validatePhoneInput,
} from "@/lib/phone";
import type { Customer } from "@/lib/types";

interface CustomerFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer: Customer | null;
  onSaved?: () => void;
}

interface FormErrors {
  name?: string;
  phone?: string;
  creditLimit?: string;
}

interface CustomerFormContentProps {
  customer: Customer | null;
  onOpenChange: (open: boolean) => void;
  onSaved?: () => void;
}

function CustomerFormContent({
  customer,
  onOpenChange,
  onSaved,
}: CustomerFormContentProps) {
  const isEdit = customer !== null;

  const [name, setName] = useState(customer?.name ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [creditLimit, setCreditLimit] = useState(
    customer?.credit_limit != null ? String(customer.credit_limit) : "",
  );
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const nextErrors: FormErrors = {};
    const trimmedName = name.trim();
    if (!trimmedName) nextErrors.name = "Ingresá el nombre del cliente.";

    const phoneError = validatePhoneInput(phone);
    if (phoneError) nextErrors.phone = phoneError;

    let creditLimitValue: number | null = null;
    if (creditLimit.trim() !== "") {
      const parsed = parsePriceInput(creditLimit);
      if (!parsed.ok) {
        nextErrors.creditLimit =
          parsed.message === "El precio no puede ser negativo"
            ? "El límite de crédito no puede ser negativo."
            : "Ingresá un límite de crédito válido.";
      } else {
        creditLimitValue = parsed.value;
      }
    }

    setErrors(nextErrors);
    setFormError(null);
    if (Object.keys(nextErrors).length > 0) return;

    const payload = {
      name: trimmedName,
      phone: phone.trim() || null,
      credit_limit: creditLimitValue,
    };

    setSubmitting(true);
    try {
      if (customer) {
        await updateCustomer(customer.id, payload);
        toast.success("Cliente actualizado correctamente");
      } else {
        await createCustomer(payload);
        toast.success("Cliente creado correctamente");
      }
      onOpenChange(false);
      onSaved?.();
    } catch (caught) {
      const message = getApiErrorMessage(caught);
      setFormError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <DialogContent
      showCloseButton={false}
      className="flex max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden border border-line-strong bg-card p-0 text-card-foreground sm:max-w-md"
    >
      <DialogHeader className="relative shrink-0 border-b border-border px-4 py-3.5 pr-12 sm:px-5 sm:pr-14">
        <DialogTitle className="text-base font-semibold text-foreground">
          {isEdit ? "Editar cliente" : "Nuevo cliente"}
        </DialogTitle>
        <DialogDescription className="text-sm text-muted-foreground">
          {isEdit
            ? "Actualizá los datos del cliente. El saldo pendiente no cambia."
            : "Agregá un cliente para ventas fiadas o mixtas."}
        </DialogDescription>
        <DialogClose
          render={
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="absolute top-3 right-3 text-muted-foreground hover:text-foreground"
              aria-label="Cerrar"
              disabled={submitting}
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
                <AlertTitle>No se pudo guardar el cliente</AlertTitle>
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            ) : null}
            <Field data-invalid={errors.name ? true : undefined}>
              <FieldLabel htmlFor="customer-name">
                Nombre{" "}
                <span className="text-danger" aria-hidden>
                  *
                </span>
              </FieldLabel>
              <Input
                id="customer-name"
                value={name}
                onChange={(event) => {
                  setName(event.target.value);
                  setErrors((prev) => ({ ...prev, name: undefined }));
                }}
                placeholder="Ej.: María Fernández"
                autoComplete="off"
                aria-invalid={errors.name ? true : undefined}
                className="h-9 border-line-strong bg-glass"
              />
              {errors.name ? <FieldError>{errors.name}</FieldError> : null}
            </Field>
            <Field data-invalid={errors.phone ? true : undefined}>
              <FieldLabel htmlFor="customer-phone">
                Teléfono{" "}
                <span className="font-normal text-muted-foreground">
                  (opcional)
                </span>
              </FieldLabel>
              <Input
                id="customer-phone"
                type="tel"
                inputMode="tel"
                autoComplete="off"
                maxLength={PHONE_MAX_LENGTH}
                value={phone}
                onChange={(event) => {
                  setPhone(sanitizePhoneInput(event.target.value));
                  setErrors((prev) => ({ ...prev, phone: undefined }));
                }}
                placeholder="Ej.: +54 (11) 5555-1234"
                aria-invalid={errors.phone ? true : undefined}
                className="h-9 border-line-strong bg-glass tabular-nums"
              />
              {errors.phone ? (
                <FieldError>{errors.phone}</FieldError>
              ) : (
                <FieldDescription>
                  Solo números, espacios, +, paréntesis y guiones (hasta{" "}
                  {PHONE_MAX_LENGTH} caracteres).
                </FieldDescription>
              )}
            </Field>
            <Field data-invalid={errors.creditLimit ? true : undefined}>
              <FieldLabel htmlFor="customer-limit">
                Límite de crédito{" "}
                <span className="font-normal text-muted-foreground">
                  (opcional)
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
                  id="customer-limit"
                  value={creditLimit}
                  onChange={(event) => {
                    setCreditLimit(event.target.value);
                    setErrors((prev) => ({ ...prev, creditLimit: undefined }));
                  }}
                  inputMode="decimal"
                  placeholder="Sin límite"
                  autoComplete="off"
                  aria-invalid={errors.creditLimit ? true : undefined}
                  className="h-9 border-line-strong bg-glass pl-7 tabular-nums"
                />
              </div>
              {errors.creditLimit ? (
                <FieldError>{errors.creditLimit}</FieldError>
              ) : (
                <FieldDescription>
                  Dejalo vacío para clientes sin límite de crédito.
                </FieldDescription>
              )}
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
            disabled={submitting}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            size="lg"
            className="h-10 sm:min-w-36"
            disabled={submitting}
          >
            {submitting
              ? isEdit
                ? "Guardando…"
                : "Creando…"
              : isEdit
                ? "Guardar cambios"
                : "Crear cliente"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

export function CustomerFormDialog({
  open,
  onOpenChange,
  customer,
  onSaved,
}: CustomerFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? (
        <CustomerFormContent
          customer={customer}
          onOpenChange={onOpenChange}
          onSaved={onSaved}
        />
      ) : null}
    </Dialog>
  );
}
