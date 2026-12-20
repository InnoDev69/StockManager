"use client";

import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { QtyInput } from "@/components/shared/qty-input";
import {
  formatCurrency,
  formatPricePerUnit,
  formatStockDisponible,
  round2,
} from "@/lib/format";
import type { Product } from "@/lib/types";

interface CartLineRowProps {
  product: Product;
  quantity: number;
  draft: string;
  error: string | null;
  onDraftChange: (productId: number, value: string) => void;
  onCommit: (productId: number, raw: string) => void;
  onRemove: (productId: number) => void;
}

export function CartLineRow({
  product,
  quantity,
  draft,
  error,
  onDraftChange,
  onCommit,
  onRemove,
}: CartLineRowProps) {
  return (
    <div className="flex min-w-0 flex-col gap-2 py-3 first:pt-0 last:pb-0">
      <div className="flex min-w-0 items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium text-pretty text-foreground">
            {product.name}
          </p>
          <p className="mt-0.5 text-sm text-muted-foreground">
            <span className="tabular-nums">
              {formatPricePerUnit(product.price, product.sale_unit)}
            </span>
            {" · "}
            <span
              className={
                product.stock <= product.min_stock
                  ? "text-warning tabular-nums"
                  : "tabular-nums"
              }
            >
              {formatStockDisponible(product.stock, product.sale_unit)}
            </span>
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="shrink-0 text-muted-foreground hover:text-danger"
          onClick={() => onRemove(product.id)}
          aria-label={`Quitar ${product.name} del carrito`}
        >
          <XIcon />
        </Button>
      </div>
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <QtyInput
            value={draft}
            onChange={(value) => onDraftChange(product.id, value)}
            onCommit={(value) => onCommit(product.id, value)}
            unit={product.sale_unit}
            ariaLabel={`Cantidad de ${product.name}`}
            invalid={Boolean(error)}
            className="w-32"
          />
          {error ? (
            <p role="alert" className="max-w-56 text-sm text-pretty text-destructive">
              {error}
            </p>
          ) : null}
        </div>
        <span className="shrink-0 pt-2 text-sm font-semibold text-foreground tabular-nums">
          {formatCurrency(round2(quantity * product.price))}
        </span>
      </div>
    </div>
  );
}
