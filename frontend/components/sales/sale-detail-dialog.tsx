"use client";

import Link from "next/link";
import { PencilIcon, XIcon } from "lucide-react";
import { PaymentMethodBadge } from "@/components/shared/status-badges";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  formatCurrency,
  formatDate,
  formatQuantityShort,
} from "@/lib/format";
import type { Sale } from "@/lib/types";
import { cn } from "@/lib/utils";

interface SaleDetailDialogProps {
  sale: Sale | null;
  onClose: () => void;
}

export function SaleDetailDialog({ sale, onClose }: SaleDetailDialogProps) {
  if (!sale) return null;

  const hasPending = sale.pending > 0;

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-[calc(100%-1.5rem)] flex-col gap-0 overflow-hidden border border-line-strong bg-card p-0 text-card-foreground sm:max-w-xl"
      >
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="absolute top-3 right-3 text-muted-foreground hover:text-foreground"
          onClick={onClose}
          aria-label="Cerrar detalle de venta"
        >
          <XIcon />
        </Button>

        <DialogHeader className="shrink-0 border-b border-border px-4 py-3.5 pr-12 sm:px-5">
          <DialogTitle className="text-base font-semibold text-foreground">
            Venta #{sale.id}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {formatDate(sale.date, true)} · Vendedor: {sale.vendedor}
          </DialogDescription>
        </DialogHeader>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-5">
          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <div className="min-w-0 rounded-lg border border-border bg-glass p-3">
              <p className="text-sm text-muted-foreground">Método de pago</p>
              <div className="mt-1.5">
                <PaymentMethodBadge method={sale.payment_method} />
              </div>
            </div>
            <div className="min-w-0 rounded-lg border border-border bg-glass p-3">
              <p className="text-sm text-muted-foreground">Cliente</p>
              <p className="mt-1.5 text-sm font-medium text-pretty text-foreground">
                {sale.customer_name ?? "Sin cliente asociado"}
              </p>
            </div>
            {sale.payment_method === "Mixto" ? (
              <div className="min-w-0 rounded-lg border border-border bg-glass p-3">
                <p className="text-sm text-muted-foreground">Monto abonado</p>
                <p className="mt-1.5 text-sm font-medium text-foreground tabular-nums">
                  {formatCurrency(sale.amount_paid ?? 0)}
                </p>
              </div>
            ) : null}
            <div className="min-w-0 rounded-lg border border-border bg-glass p-3">
              <p className="text-sm text-muted-foreground">Deuda pendiente</p>
              <p
                className={cn(
                  "mt-1.5 text-sm font-medium tabular-nums",
                  hasPending ? "text-warning" : "text-foreground",
                )}
              >
                {hasPending ? formatCurrency(sale.pending) : "Sin deuda"}
              </p>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto rounded-lg border border-border">
            <Table className="min-w-[460px]">
              <TableHeader className="bg-panel">
                <TableRow className="border-border hover:bg-transparent">
                  <TableHead className="py-2 pl-3 text-muted-foreground">
                    Producto
                  </TableHead>
                  <TableHead className="py-2 text-right text-muted-foreground">
                    Cantidad
                  </TableHead>
                  <TableHead className="py-2 text-right text-muted-foreground">
                    Precio unit.
                  </TableHead>
                  <TableHead className="py-2 pr-3 text-right text-muted-foreground">
                    Subtotal
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sale.products.map((item, index) => (
                  <TableRow
                    key={`${item.item_id}-${index}`}
                    className="border-border hover:bg-glass"
                  >
                    <TableCell className="py-2.5 pl-3 align-middle text-sm font-medium text-pretty text-foreground">
                      {item.name}
                    </TableCell>
                    <TableCell className="py-2.5 text-right align-middle text-sm text-foreground tabular-nums whitespace-nowrap">
                      {formatQuantityShort(item.quantity, item.sale_unit)}
                    </TableCell>
                    <TableCell className="py-2.5 text-right align-middle text-sm text-muted-foreground tabular-nums whitespace-nowrap">
                      {formatCurrency(item.price)}
                      <span className="text-xs text-muted-foreground">
                        /{item.sale_unit === "kg" ? "kg" : "u"}
                      </span>
                    </TableCell>
                    <TableCell className="py-2.5 pr-3 text-right align-middle text-sm font-medium text-foreground tabular-nums whitespace-nowrap">
                      {formatCurrency(item.subtotal)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="mt-4 flex items-center justify-between gap-3 rounded-lg border border-border bg-panel/60 px-3.5 py-3">
            <span className="text-sm font-medium text-muted-foreground">
              Total de la venta
            </span>
            <span className="text-[clamp(1.4rem,2.4vw,1.9rem)] leading-none font-semibold tracking-tight text-foreground tabular-nums">
              {formatCurrency(sale.total)}
            </span>
          </div>
        </div>

        <DialogFooter className="sticky bottom-0 z-10 mx-0 mb-0 shrink-0 flex-col-reverse gap-2 rounded-b-xl border-t border-border bg-card px-4 py-3 sm:flex-row sm:justify-end sm:px-5">
          <Button
            type="button"
            variant="outline"
            size="lg"
            className="h-10 border-line-strong bg-glass sm:min-w-28"
            onClick={onClose}
          >
            Cerrar
          </Button>
          <Link
            href={`/sales/${sale.id}/edit`}
            className={cn(buttonVariants({ size: "lg" }), "h-10 gap-2 px-4")}
          >
            <PencilIcon data-icon="inline-start" />
            Editar venta
          </Link>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
