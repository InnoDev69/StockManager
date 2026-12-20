import { Badge } from "@/components/ui/badge";
import { getStockStatus, stockStatusLabel } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { PaymentMethod, Product, SaleUnit } from "@/lib/types";

const stockTone: Record<string, string> = {
  ok: "bg-success/12 text-success",
  low: "bg-warning/12 text-warning",
  out: "bg-danger/12 text-danger",
  untracked: "bg-panel text-muted-foreground",
};

export function StockStatusBadge({
  product,
  className,
}: {
  product: Pick<Product, "track_stock" | "stock" | "min_stock">;
  className?: string;
}) {
  const status = getStockStatus(product);
  return (
    <Badge
      variant="outline"
      className={cn("border-transparent", stockTone[status], className)}
    >
      {stockStatusLabel(status)}
    </Badge>
  );
}

const paymentTone: Record<PaymentMethod, string> = {
  Efectivo: "bg-success/12 text-success",
  Transferencia: "bg-brand/12 text-brand",
  Fiado: "bg-warning/12 text-warning",
  Mixto: "bg-primary/15 text-primary",
};

export function PaymentMethodBadge({
  method,
  className,
}: {
  method: PaymentMethod;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn("border-transparent", paymentTone[method], className)}
    >
      {method}
    </Badge>
  );
}

export function UnitBadge({
  unit,
  long = false,
  className,
}: {
  unit: SaleUnit;
  long?: boolean;
  className?: string;
}) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "border-line-strong bg-glass text-muted-foreground",
        className,
      )}
    >
      {unit === "kg" ? (long ? "Kilogramo (kg)" : "kg") : long ? "Unidad" : "u"}
    </Badge>
  );
}
