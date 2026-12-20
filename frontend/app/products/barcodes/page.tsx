"use client";

import { PageHeader } from "@/components/page-header";
import { BarcodesView } from "@/components/products/barcodes-view";

export default function ProductBarcodesPage() {
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <PageHeader
        title="Códigos de barras"
        description="Revisá y actualizá el código de barras de cada producto. Podés escribir uno nuevo, regenerarlo como PRD###### o mantener el actual."
        backHref="/products"
        backLabel="Volver al inventario"
      />
      <BarcodesView />
    </div>
  );
}
