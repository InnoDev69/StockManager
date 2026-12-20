"use client";

import { use } from "react";
import { PageHeader } from "@/components/page-header";
import { SaleEditView } from "@/components/sales/sale-edit-view";

export default function EditSalePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const saleId = Number(id);

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <PageHeader
        title={`Editar venta #${Number.isFinite(saleId) ? saleId : ""}`}
        description="Ajustá las cantidades o el método de pago. El stock y la deuda del cliente se recalculan automáticamente."
        backHref="/sales"
        backLabel="Volver a ventas"
      />
      {Number.isFinite(saleId) && saleId > 0 ? (
        <SaleEditView saleId={saleId} />
      ) : null}
    </div>
  );
}
