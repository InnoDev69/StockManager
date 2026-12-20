"use client";

import { PageHeader } from "@/components/page-header";
import { PosView } from "@/components/pos/pos-view";

export default function NewSalePage() {
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <PageHeader
        title="Nueva Venta"
        description="Buscá productos, armá el carrito con cantidades por unidad o por kilogramo y confirmá el cobro."
        backHref="/sales"
        backLabel="Volver a ventas"
      />
      <PosView />
    </div>
  );
}
