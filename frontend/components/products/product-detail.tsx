import Link from "next/link";
import {
  CircleCheckIcon,
  PencilIcon,
  ShoppingCartIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { StockStatusBadge, UnitBadge } from "@/components/shared/status-badges";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  formatCurrency,
  formatDate,
  formatPricePerUnit,
  formatQuantityShort,
  formatStockDisponible,
  getStockStatus,
  unitLabel,
} from "@/lib/format";
import type { Product } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ProductDetail({ product }: { product: Product }) {
  const status = getStockStatus(product);
  const isOut = status === "out";
  const isLow = status === "low";

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <PageHeader
        title={product.name}
        description={product.description || "Este producto no tiene descripción."}
        backHref="/products"
        backLabel="Volver al inventario"
        actions={
          <>
            <Link
              href="/sales/new"
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "gap-2 border-line-strong bg-glass px-3",
              )}
            >
              <ShoppingCartIcon data-icon="inline-start" />
              Vender
            </Link>
            <Link
              href={`/products/${product.id}/edit`}
              className={cn(buttonVariants({ size: "lg" }), "gap-2 px-3")}
            >
              <PencilIcon data-icon="inline-start" />
              Editar producto
            </Link>
          </>
        }
      />

      {isOut ? (
        <Alert variant="destructive" className="border-danger/30 bg-danger/10">
          <TriangleAlertIcon />
          <AlertTitle>Producto sin stock</AlertTitle>
          <AlertDescription>
            El stock actual es {formatQuantityShort(product.stock, product.sale_unit)} y el
            stock mínimo es {formatQuantityShort(product.min_stock, product.sale_unit)}.
            Reponé existencias para poder venderlo.
          </AlertDescription>
        </Alert>
      ) : isLow ? (
        <Alert className="border-warning/30 bg-warning/10 text-warning">
          <TriangleAlertIcon />
          <AlertTitle>Stock bajo</AlertTitle>
          <AlertDescription className="text-muted-foreground">
            El stock actual ({formatQuantityShort(product.stock, product.sale_unit)}) está
            en o por debajo del mínimo configurado (
            {formatQuantityShort(product.min_stock, product.sale_unit)}). Conviene reponer
            pronto.
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Card className="order-2 min-w-0 gap-0 border border-border bg-card py-0 ring-0 lg:order-1">
          <CardHeader className="border-b border-border px-4 py-3.5 sm:px-5">
            <CardTitle className="text-base font-semibold text-foreground">
              Información del producto
            </CardTitle>
            <CardDescription className="text-sm text-muted-foreground">
              Datos registrados en el inventario.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 sm:p-5">
            <dl className="grid min-w-0 gap-x-6 gap-y-4 sm:grid-cols-2">
              <div className="min-w-0">
                <dt className="text-sm text-muted-foreground">
                  Código de barras
                </dt>
                <dd className="mt-1 font-mono text-sm text-foreground">
                  {product.barcode}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-sm text-muted-foreground">Unidad de venta</dt>
                <dd className="mt-1">
                  <UnitBadge unit={product.sale_unit} long />
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-sm text-muted-foreground">Precio de venta</dt>
                <dd className="mt-1 text-sm font-medium text-foreground tabular-nums">
                  {formatPricePerUnit(product.price, product.sale_unit)}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-sm text-muted-foreground">Vencimiento</dt>
                <dd className="mt-1 text-sm text-foreground tabular-nums">
                  {product.expiration_date
                    ? formatDate(product.expiration_date)
                    : "Sin vencimiento"}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-sm text-muted-foreground">Estado</dt>
                <dd className="mt-1">
                  <span className="inline-flex items-center gap-1.5 text-sm text-success">
                    <CircleCheckIcon className="size-4" aria-hidden />
                    {product.status === 1 ? "Activo" : "Inactivo"}
                  </span>
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-sm text-muted-foreground">
                  Última actualización
                </dt>
                <dd className="mt-1 text-sm text-foreground tabular-nums">
                  {formatDate(product.updated_at, true)}
                </dd>
              </div>
              <div className="min-w-0 sm:col-span-2">
                <dt className="text-sm text-muted-foreground">Descripción</dt>
                <dd className="mt-1 text-sm text-pretty text-foreground">
                  {product.description || "Sin descripción."}
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>

        <Card className="order-1 min-w-0 gap-0 border border-border bg-card py-0 ring-0 lg:order-2">
          <CardHeader className="flex-row items-start justify-between gap-3 border-b border-border px-4 py-3.5 sm:px-5">
            <div className="min-w-0">
              <CardTitle className="text-base font-semibold text-foreground">
                Stock y precio
              </CardTitle>
              <CardDescription className="text-sm text-muted-foreground">
                {unitLabel(product.sale_unit)}
              </CardDescription>
            </div>
            <StockStatusBadge product={product} />
          </CardHeader>
          <CardContent className="flex flex-col gap-4 p-4 sm:p-5">
            <div className="min-w-0 rounded-lg border border-border bg-panel/60 p-3.5">
              <p className="text-sm text-muted-foreground">Precio</p>
              <p className="mt-1 text-[clamp(1.4rem,2.4vw,1.9rem)] leading-tight font-semibold tracking-tight text-foreground tabular-nums">
                {formatCurrency(product.price)}
                <span className="ml-1 text-sm font-medium text-muted-foreground">
                  /{product.sale_unit === "kg" ? "kg" : "u"}
                </span>
              </p>
            </div>
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0 rounded-lg border border-border bg-glass p-3.5">
                <dt className="text-sm text-muted-foreground">Stock actual</dt>
                <dd className="mt-1 text-lg font-semibold text-foreground tabular-nums">
                  {formatQuantityShort(product.stock, product.sale_unit)}
                </dd>
                <dd className="mt-1 text-sm text-muted-foreground">
                  {formatStockDisponible(product.stock, product.sale_unit)}
                </dd>
              </div>
              <div className="min-w-0 rounded-lg border border-border bg-glass p-3.5">
                <dt className="text-sm text-muted-foreground">Stock mínimo</dt>
                <dd className="mt-1 text-lg font-semibold text-foreground tabular-nums">
                  {formatQuantityShort(product.min_stock, product.sale_unit)}
                </dd>
                <dd className="mt-1 text-sm text-muted-foreground">
                  Alerta cuando el stock llega a este valor.
                </dd>
              </div>
            </dl>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
