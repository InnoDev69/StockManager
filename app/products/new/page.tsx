"use client"

import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { ProductForm } from "@/components/products/product-form"
import { PageHeader } from "@/components/shared"
import { Button } from "@/components/ui/button"

export default function NewProductPage() {
  return (
    <div className="flex flex-col">
      <PageHeader
        title="Nuevo producto"
        description="Registra un producto para venderlo por unidad o por kilogramo."
        actions={
          <Button variant="outline" asChild>
            <Link href="/products">
              <ArrowLeft data-icon="inline-start" aria-hidden />
              Volver al inventario
            </Link>
          </Button>
        }
      />
      <ProductForm mode="create" cancelHref="/products" />
    </div>
  )
}
