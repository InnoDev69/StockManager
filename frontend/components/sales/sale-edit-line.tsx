"use client";

import { QtyInput } from "@/components/shared/qty-input";
import {
  formatCurrency,
  formatPricePerUnit,
  formatQuantityShort,
  formatStockDisponible,
  round2,
} from "@/lib/format";
import type { SaleUnit } from "@/lib/types";

interface SaleEditLineProps {
  itemId: number;
  name: string;
  unit: SaleUnit;
  price: number;
  originalQuantity: number;
  quantity: number;
  draft: string;
  error: string | null;
  currentStock: number;
  onDraftChange: (itemId: number, value: string) => void;
  onCommit: (itemId: number, raw: string) => void;
}

export function SaleEditLine({
  itemId,
  name,
  unit,
  price,
  originalQuantity,
  quantity,
  draft,
  error,
  currentStock,
  onDraftChange,
  onCommit,
}: SaleEditLineProps) {
  const available = Math.round((currentStock + originalQuantity) * 1000) / 1000;

  return (
    <div className="flex min-w-0 flex-col gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <p className="text-sm font-medium text-pretty text-foreground">{name}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            <span className="tabular-nums">
              {formatPricePerUnit(price, unit)}
            </span>
            {" · "}
            Cantidad original:{" "}
            <span className="text-foreground tabular-nums">
              {formatQuantityShort(originalQuantity, unit)}
            </span>
          </p>
        </div>
        <span className="shrink-0 pt-0.5 text-sm font-semibold text-foreground tabular-nums">
          {formatCurrency(round2(quantity * price))}
        </span>
      </div>

      <div className="flex min-w-0 flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <label
            htmlFor={`sale-line-${itemId}`}
            className="text-sm text-muted-foreground"
          >
            Nueva cantidad
          </label>
          <QtyInput
            id={`sale-line-${itemId}`}
            value={draft}
            onChange={(value) => onDraftChange(itemId, value)}
            onCommit={(value) => onCommit(itemId, value)}
            unit={unit}
            ariaLabel={`Cantidad de ${name}`}
            invalid={Boolean(error)}
            className="w-32"
          />
        </div>
        {error ? (
          <p role="alert" className="text-sm text-pretty text-destructive">
            {error}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            Stock actual:{" "}
            <span className="tabular-nums">
              {formatStockDisponible(currentStock, unit)}
            </span>{" "}
            · Disponible al editar:{" "}
            <span className="text-foreground tabular-nums">
              {formatQuantityShort(available, unit)}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}
