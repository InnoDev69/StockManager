"use client";

import Link from "next/link";
import { ShoppingCartIcon } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { SalesHistory } from "@/components/sales/sales-history";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function SalesPage() {
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <PageHeader
        title="Ventas"
        description="Historial de ventas con filtros por producto y rango de fechas, detalle completo y edición de cantidades."
        actions={
          <Link
            href="/sales/new"
            className={cn(buttonVariants({ size: "lg" }), "gap-2 px-3")}
          >
            <ShoppingCartIcon data-icon="inline-start" />
            Nueva venta
          </Link>
        }
      />
      <SalesHistory />
    </div>
  );
}
