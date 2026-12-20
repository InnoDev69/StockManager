"use client";

import { use } from "react";
import Link from "next/link";
import { PackageXIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ProductForm } from "@/components/products/product-form";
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
import { formatQuantityShort } from "@/lib/format";
import { useProduct } from "@/lib/hooks";

export default function EditProductPage({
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
      <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-5">
        <PageHeader
          title="Cargando producto…"
          description="Preparando el formulario de edición."
        />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (!validId || error || !product) {
    return (
      <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-5">
        <PageHeader
          title="Producto no encontrado"
          description="No se puede editar un producto que no existe."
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

  return (
    <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-5">
      <PageHeader
        title="Editar producto"
        description={`${product.name} · Stock actual: ${formatQuantityShort(product.stock, product.sale_unit)} · Stock mínimo: ${formatQuantityShort(product.min_stock, product.sale_unit)}`}
        backHref={`/products/${product.id}`}
        backLabel="Volver al producto"
      />
      <ProductForm key={product.id} mode="edit" product={product} />
    </div>
  );
}
