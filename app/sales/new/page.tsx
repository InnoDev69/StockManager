"use client"

import Link from "next/link"
import { History } from "lucide-react"
import { SaleEditor } from "@/components/sales/sale-editor"
import { PageHeader } from "@/components/shared"
import { Button } from "@/components/ui/button"

export default function NewSalePage() {
  return (
    <div className="flex flex-col">
      <PageHeader
        title="Nueva venta"
        description="Busca productos, arma el carrito y confirma el método de pago."
        actions={
          <Button variant="outline" asChild>
            <Link href="/sales">
              <History data-icon="inline-start" aria-hidden />
              Historial de ventas
            </Link>
          </Button>
        }
      />
      <SaleEditor mode="create" />
    </div>
  )
}
