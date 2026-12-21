"use client";

import Link from "next/link";
import { BarcodeIcon, FileDownIcon, PlusIcon } from "lucide-react";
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
          <>
            <Link
              href="/products/export-view"
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "h-9 gap-2 border-line-strong bg-glass px-3",
              )}
            >
              <FileDownIcon data-icon="inline-start" />
              Exportar
            </Link>
            <Link
              href="/products/barcodes"
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "h-9 gap-2 border-line-strong bg-glass px-3",
              )}
            >
              <BarcodeIcon data-icon="inline-start" />
              Códigos de barras
            </Link>
            <Link
              href="/products/new"
              className={cn(buttonVariants({ size: "lg" }), "h-9 gap-2 px-3")}
            >
              <PlusIcon data-icon="inline-start" />
              Nuevo producto
            </Link>
          </>
        }
      />
      <ProductsView />
    </div>
  );
}
