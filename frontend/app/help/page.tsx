import Link from "next/link";
import {
  ArrowRightIcon,
  BoxesIcon,
  HandCoinsIcon,
  KeyboardIcon,
  PackageIcon,
  ReceiptTextIcon,
  ShoppingCartIcon,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

const GUIDES = [
  {
    title: "Registrar una venta",
    icon: ShoppingCartIcon,
    tone: "bg-brand/10 text-brand",
    href: "/sales/new",
    cta: "Ir a Nueva Venta",
    points: [
      "Buscá el producto por nombre o código de barras y presioná Enter para agregarlo.",
      "Los productos por unidad usan cantidades enteras; los productos por kilo aceptan hasta 3 decimales con coma o punto.",
      "En el carrito podés ajustar la cantidad de cada línea; si supera el stock, se avisa antes de cobrar.",
      "Elegí Efectivo, Transferencia, Fiado o Mixto en el modal de Confirmar Venta.",
    ],
  },
  {
    title: "Unidades y kilogramos",
    icon: BoxesIcon,
    tone: "bg-primary/15 text-primary",
    href: "/products",
    cta: "Ver inventario",
    points: [
      "Las cantidades por kilo se muestran siempre con tres decimales y unidad: 0,500 kg, 1,500 kg.",
      "Las cantidades por unidad se muestran como 3 u o 1 producto según el contexto.",
      "Los precios indican su base: $8.900,00/kg o $2.850,00/u.",
      "No se permiten cantidades en cero o negativas, ni más de tres decimales en kilogramos.",
    ],
  },
  {
    title: "Stock y alertas",
    icon: PackageIcon,
    tone: "bg-warning/10 text-warning",
    href: "/inventory",
    cta: "Ver resumen de stock",
    points: [
      "Cada producto tiene un stock actual y un stock mínimo configurado.",
      "Un producto se marca como Stock bajo cuando su cantidad es menor o igual al mínimo, y como Sin stock cuando llega a cero.",
      "El contador de alertas aparece en la barra lateral y en la campana de notificaciones.",
      "Al reponer el stock desde Editar producto, la alerta desaparece automáticamente.",
    ],
  },
  {
    title: "Fiado y pago mixto",
    icon: HandCoinsIcon,
    tone: "bg-success/10 text-success",
    href: "/customers",
    cta: "Ir a Fiados",
    points: [
      "Fiado requiere seleccionar un cliente: el total de la venta se suma a su deuda.",
      "Mixto requiere un cliente y un monto abonado mayor a 0 y menor al total: la diferencia queda como deuda.",
      "Si el cliente tiene límite de crédito y la deuda lo supera, la venta no se procesa.",
      "Desde Fiados podés registrar pagos y consultar el saldo pendiente de cada cliente.",
    ],
  },
  {
    title: "Historial y edición de ventas",
    icon: ReceiptTextIcon,
    tone: "bg-brand/10 text-brand",
    href: "/sales",
    cta: "Ver historial de ventas",
    points: [
      "Filtrá las ventas por nombre de producto y por rango de fechas (desde no puede ser posterior a hasta).",
      "Abrí Ver detalle para revisar cantidades, precios, método de pago y deuda pendiente.",
      "Al editar una venta, Stockly devuelve las cantidades originales al stock y descuenta las nuevas.",
      "También se recalcula la deuda del cliente si cambia el total o el método de pago.",
    ],
  },
  {
    title: "Atajos y navegación",
    icon: KeyboardIcon,
    tone: "bg-panel text-muted-foreground",
    href: "/settings",
    cta: "Ir a Configuración",
    points: [
      "En Nueva Venta, escribí la cantidad y presioná Enter para agregar el producto al carrito.",
      "Enter también confirma el cambio de cantidad dentro del carrito y en la edición de ventas.",
      "El menú lateral se puede contraer en pantallas grandes y se abre como panel en pantallas angostas.",
      "Las fechas se muestran siempre como DD/MM/AAAA o DD/MM/AAAA HH:mm.",
    ],
  },
] as const;

export default function HelpPage() {
  return (
    <div className="mx-auto flex w-full max-w-4xl min-w-0 flex-col gap-5">
      <PageHeader
        title="Ayuda"
        description="Guía rápida de Stockly: ventas, inventario, unidades, fiados y edición de operaciones."
        actions={
          <Link
            href="/sales/new"
            className={cn(buttonVariants({ size: "lg" }), "gap-2 px-3")}
          >
            <ShoppingCartIcon data-icon="inline-start" />
            Empezar una venta
          </Link>
        }
      />

      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        {GUIDES.map((guide) => {
          const Icon = guide.icon;
          return (
            <Card
              key={guide.title}
              className="min-w-0 gap-0 border border-border bg-card py-0 ring-0"
            >
              <CardHeader className="border-b border-border px-4 py-3.5">
                <div className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      "flex size-9 shrink-0 items-center justify-center rounded-lg",
                      guide.tone,
                    )}
                  >
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <CardTitle className="text-base font-semibold text-foreground">
                    {guide.title}
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 p-4 sm:p-5">
                <ul className="flex list-disc flex-col gap-2 pl-4 text-sm text-pretty text-muted-foreground marker:text-muted-foreground">
                  {guide.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
                <Link
                  href={guide.href}
                  className="mt-1 inline-flex w-fit items-center gap-1 rounded-sm text-sm font-medium text-brand outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {guide.cta}
                  <ArrowRightIcon className="size-4" aria-hidden />
                </Link>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card className="min-w-0 gap-0 border border-border bg-card py-0 ring-0">
        <CardHeader className="border-b border-border px-4 py-3.5 sm:px-5">
          <CardTitle className="text-base font-semibold text-foreground">
            Sobre esta demo
          </CardTitle>
          <CardDescription className="text-sm text-pretty text-muted-foreground">
            Stockly es una demo interactiva del punto de venta. Todas las
            pantallas son componentes React del lado del cliente y las llamadas
            a datos se centralizan en{" "}
            <code className="font-mono text-xs text-foreground">
              lib/api.ts
            </code>
            .
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 p-4 text-sm text-pretty text-muted-foreground sm:p-5">
          <p>
            En modo demostración los datos se guardan en el navegador y se
            mantienen entre recargas. Al conectar el backend Flask, el mismo
            adaptador usa{" "}
            <code className="font-mono text-xs text-foreground">
              NEXT_PUBLIC_API_URL
            </code>{" "}
            y los endpoints{" "}
            <code className="font-mono text-xs text-foreground">
              /api/products
            </code>
            ,{" "}
            <code className="font-mono text-xs text-foreground">
              /api/sales
            </code>
            ,{" "}
            <code className="font-mono text-xs text-foreground">
              /api/customers
            </code>{" "}
            y{" "}
            <code className="font-mono text-xs text-foreground">
              /api/settings/*
            </code>
            .
          </p>
          <p>
            Podés restablecer el catálogo, las ventas y los clientes de ejemplo
            desde Configuración.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
