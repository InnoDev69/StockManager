import type { Metadata } from "next";
import { ExportView } from "@/components/products/export-view";

export const metadata: Metadata = {
  title: "Exportar productos",
  description:
    "Vista previa del catálogo de productos para imprimir o descargar en CSV con cantidades exactas por unidad o kilogramo.",
};

export default function ProductsExportViewPage() {
  return <ExportView />;
}
