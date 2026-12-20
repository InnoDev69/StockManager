"use client"

import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { ArrowLeft, Pencil, ReceiptText, TriangleAlert } from "lucide-react"
import { SaleEditor } from "@/components/sales/sale-editor"
import { EmptyState, PageHeader } from "@/components/shared"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { saleNumberLabel } from "@/lib/domain"
import { formatDateTime } from "@/lib/format"
import { useStockly } from "@/lib/store"

export default function EditSalePage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const { sales } = useStockly()

  const id = Array.isArray(params.id) ? params.id[0] : params.id
  const sale = sales.find((candidate) => candidate.id === id)

  if (!sale) {
    return (
      <div className="flex flex-col">
        <PageHeader title="Venta no encontrada" description="La venta que intentas editar ya no existe." />
        <EmptyState
          icon={ReceiptText}
          title="No encontramos esta venta"
          description="Puede que el enlace esté incompleto o que la venta se haya eliminado del historial."
          action={
            <Button asChild>
              <Link href="/sales">
                <ArrowLeft data-icon="inline-start" aria-hidden />
                Volver al historial
              </Link>
            </Button>
          }
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title={`Editar venta ${saleNumberLabel(sale.number)}`}
        description={`Registrada el ${formatDateTime(sale.date)} · ${sale.vendor}`}
        actions={
          <>
            <Button variant="outline" asChild>
              <Link href="/sales">
                <ArrowLeft data-icon="inline-start" aria-hidden />
                Volver al historial
              </Link>
            </Button>
            <Button variant="ghost" onClick={() => router.push(`/sales?venta=${sale.id}`)}>
              <Pencil data-icon="inline-start" aria-hidden />
              Ver comprobante
            </Button>
          </>
        }
      />

      <Alert className="mb-4 border-info/30 bg-info-soft text-info [&>svg]:text-info">
        <TriangleAlert aria-hidden />
        <AlertTitle className="text-info">Edición de venta</AlertTitle>
        <AlertDescription className="text-muted-foreground">
          Al guardar, el stock se recalcula automáticamente: se devuelven las cantidades originales y se
          descuentan las nuevas. Si la venta tiene saldo fiado, la deuda del cliente también se actualiza.
        </AlertDescription>
      </Alert>

      <SaleEditor key={sale.id} mode="edit" originalSale={sale} />
    </div>
  )
}
