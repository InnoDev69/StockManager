"use client";

import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ProductsView } from "@/components/products/products-view";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function ProductsPage() {
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <PageHeader
        title="Inventario"
        description="Gestioná todos los productos: stock por unidad o kilogramo, precios, vencimientos y códigos de barras."
        actions={
          <Link
            href="/products/new"
            className={cn(buttonVariants({ size: "lg" }), "gap-2 px-3")}
          >
            <PlusIcon data-icon="inline-start" />
            Nuevo producto
          </Link>
        }
      />
      <ProductsView />
    </div>
  );
}
