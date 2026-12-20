"use client";

import { use } from "react";
import Link from "next/link";
import { PackageXIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ProductDetail } from "@/components/products/product-detail";
import { buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { getApiErrorMessage } from "@/lib/api";
import { useProduct } from "@/lib/hooks";

export default function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const productId = Number(id);
  const validId = Number.isFinite(productId) && productId > 0;

  const { data: product, isLoading, error } = useProduct(
    validId ? productId : null,
  );

  if (isLoading) {
    return (
      <div className="flex min-w-0 flex-col gap-5">
        <PageHeader
          title="Cargando producto…"
          description="Estamos buscando los datos del producto."
        />
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      </div>
    );
  }

  if (!validId || error || !product) {
    return (
      <div className="flex min-w-0 flex-col gap-5">
        <PageHeader
          title="Producto no encontrado"
          description="El producto que buscás no existe o fue dado de baja."
          backHref="/products"
          backLabel="Volver al inventario"
        />
        <div className="rounded-xl border border-border bg-card p-4">
          <Empty className="border border-dashed border-line-strong py-10">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <PackageXIcon />
              </EmptyMedia>
              <EmptyTitle>No pudimos encontrar este producto</EmptyTitle>
              <EmptyDescription>
                {error
                  ? getApiErrorMessage(error)
                  : "Revisá el enlace o volvé al inventario para elegir otro producto."}
              </EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Link
                href="/products"
                className={buttonVariants({ size: "lg" })}
              >
                Ir al inventario
              </Link>
            </EmptyContent>
          </Empty>
        </div>
      </div>
    );
  }

  return <ProductDetail product={product} />;
}
