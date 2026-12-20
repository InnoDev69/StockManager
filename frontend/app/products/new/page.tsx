"use client";

import { PageHeader } from "@/components/page-header";
import { ProductForm } from "@/components/products/product-form";

export default function NewProductPage() {
  return (
    <div className="mx-auto flex w-full max-w-3xl min-w-0 flex-col gap-5">
      <PageHeader
        title="Nuevo producto"
        description="Agregá un artículo al inventario. Podés venderlo por unidad o por kilogramo."
        backHref="/products"
        backLabel="Volver al inventario"
      />
      <ProductForm mode="create" />
    </div>
  );
}
