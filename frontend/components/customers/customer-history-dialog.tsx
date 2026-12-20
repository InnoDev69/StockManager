"use client";

import {
  BanknoteIcon,
  PencilIcon,
  ShoppingBagIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react";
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
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { PaymentMethodBadge } from "@/components/shared/status-badges";
import { getApiErrorMessage } from "@/lib/api";
import {
  formatCurrency,
  formatDate,
  formatQuantityShort,
  round2,
} from "@/lib/format";
import { useCustomerHistory } from "@/lib/hooks";
import type { Customer } from "@/lib/types";
import { cn } from "@/lib/utils";

interface CustomerHistoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer: Customer | null;
  onEdit: (customer: Customer) => void;
  onRegisterPayment: (customer: Customer) => void;
}

function SummaryBox({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "warning" | "success";
}) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-glass px-3 py-2.5">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {label}
      </p>
      <p
        className={cn(
          "mt-1 text-base font-semibold break-words tabular-nums",
          tone === "warning" && "text-warning",
          tone === "success" && "text-success",
          tone === "default" && "text-foreground",
        )}
      >
        {value}
      </p>
    </div>
  );
}

export function CustomerHistoryDialog({
  open,
  onOpenChange,
  customer,
  onEdit,
  onRegisterPayment,
}: CustomerHistoryDialogProps) {
  const activeCustomerId = open ? (customer?.id ?? null) : null;
  const { data, isLoading, error } = useCustomerHistory(activeCustomerId);
  const history = data && data.customer.id === customer?.id ? data : null;
  const entries = history?.entries ?? [];
  const totals = history?.totals;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden border border-line-strong bg-card p-0 text-card-foreground sm:max-w-lg"
      >
        <DialogHeader className="relative shrink-0 border-b border-border px-4 py-3.5 pr-12 sm:px-5 sm:pr-14">
          <DialogTitle className="text-base font-semibold text-foreground">
            Historial del cliente
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {customer
              ? `${customer.name}${customer.phone ? ` · ${customer.phone}` : " · Sin teléfono"}`
              : ""}
          </DialogDescription>
          <DialogClose
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="absolute top-3 right-3 text-muted-foreground hover:text-foreground"
                aria-label="Cerrar"
              />
            }
          >
            <XIcon />
          </DialogClose>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          {error ? (
            <Alert variant="destructive" className="border-danger/30 bg-danger/10">
              <TriangleAlertIcon />
              <AlertTitle>No se pudo cargar el historial</AlertTitle>
              <AlertDescription>{getApiErrorMessage(error)}</AlertDescription>
            </Alert>
          ) : (
            <div className="flex min-w-0 flex-col gap-4">
              {totals ? (
                <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-3">
                  <SummaryBox
                    label="Saldo pendiente"
                    value={formatCurrency(totals.balance)}
                    tone={totals.balance > 0 ? "warning" : "success"}
                  />
                  <SummaryBox
                    label="Total comprado"
                    value={formatCurrency(totals.purchases)}
                  />
                  <SummaryBox
                    label="Total pagado"
                    value={formatCurrency(totals.payments)}
                    tone="success"
                  />
                </div>
              ) : null}

              {isLoading && !history ? (
                <div className="flex flex-col gap-3">
                  {[0, 1, 2].map((index) => (
                    <div key={index} className="flex items-center gap-3">
                      <Skeleton className="size-9 rounded-lg" />
                      <div className="flex flex-1 flex-col gap-2">
                        <Skeleton className="h-4 w-40" />
                        <Skeleton className="h-3 w-56" />
                      </div>
                      <Skeleton className="h-4 w-20" />
                    </div>
                  ))}
                </div>
              ) : entries.length === 0 ? (
                <Empty className="border border-dashed border-line-strong py-8">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <ShoppingBagIcon />
                    </EmptyMedia>
                    <EmptyTitle>Sin movimientos registrados</EmptyTitle>
                    <EmptyDescription>
                      Cuando registres compras fiadas o pagos de este cliente vas a
                      verlos acá.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <ul className="flex flex-col gap-2" aria-label="Movimientos del cliente">
                  {entries.map((entry) => {
                    const isPurchase = entry.type === "purchase";
                    return (
                      <li
                        key={entry.id}
                        className="flex min-w-0 items-start gap-3 rounded-lg border border-border bg-panel px-3 py-2.5"
                      >
                        <span
                          className={cn(
                            "mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg",
                            isPurchase
                              ? "bg-warning/10 text-warning"
                              : "bg-success/10 text-success",
                          )}
                          aria-hidden
                        >
                          {isPurchase ? (
                            <ShoppingBagIcon className="size-4" />
                          ) : (
                            <BanknoteIcon className="size-4" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                            <p className="text-sm font-medium text-foreground">
                              {isPurchase
                                ? `Compra #${entry.sale_id}`
                                : "Pago registrado"}
                            </p>
                            {isPurchase ? (
                              <PaymentMethodBadge method={entry.payment_method} />
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {formatDate(entry.date, true)}
                          </p>
                          {isPurchase ? (
                            <>
                              <p className="mt-1 text-sm break-words text-pretty text-muted-foreground">
                                {entry.items
                                  .map(
                                    (item) =>
                                      `${item.name} × ${formatQuantityShort(item.quantity, item.sale_unit)}`,
                                  )
                                  .join(" · ")}
                              </p>
                              {entry.pending > 0 ? (
                                <p className="mt-1 text-sm font-medium text-warning tabular-nums">
                                  Pendiente: {formatCurrency(entry.pending)}
                                </p>
                              ) : null}
                            </>
                          ) : entry.note ? (
                            <p className="mt-1 text-sm break-words text-pretty text-muted-foreground">
                              {entry.note}
                            </p>
                          ) : null}
                        </div>
                        <div className="shrink-0 text-right">
                          <p
                            className={cn(
                              "text-sm font-semibold tabular-nums whitespace-nowrap",
                              isPurchase ? "text-foreground" : "text-success",
                            )}
                          >
                            {isPurchase ? "" : "−"}
                            {formatCurrency(entry.amount)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="mx-0 mb-0 shrink-0 gap-2 rounded-b-xl border-t border-border bg-card px-4 py-3 sm:justify-between sm:px-5">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-10 gap-2 border-line-strong bg-glass sm:min-w-28"
            onClick={() => customer && onEdit(customer)}
            disabled={!customer}
          >
            <PencilIcon data-icon="inline-start" />
            Editar cliente
          </Button>
          <Button
            type="button"
            size="lg"
            className="h-10 sm:min-w-36"
            onClick={() => customer && onRegisterPayment(customer)}
            disabled={!customer || (round2(customer.balance) <= 0 && !isLoading)}
          >
            Registrar pago
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
